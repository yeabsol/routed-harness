import { lstatSync, readdirSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export function isSensitive(path: string, sensitive: readonly string[]) {
  const key = "/" + path.replaceAll("\\", "/").toLowerCase() + "/";
  return sensitive.some((prefix) => key.includes("/" + prefix + "/"));
}

export function inside(root: string, path: string) {
  const link = relative(root, path);
  return link !== ".." && !link.startsWith(".." + sep) && !isAbsolute(link);
}

export function checkPath(root: string, input: string, sensitive: readonly string[], routine: boolean) {
  const target = resolve(root, input);
  if (!inside(root, target) || target === root) return false;
  let parent = root;
  for (const part of relative(root, target).split(sep)) {
    if (part.toLowerCase() === ".git") return false;
    parent = resolve(parent, part);
    if (routine && isSensitive(relative(root, parent), sensitive)) return false;
    try {
      const stat = lstatSync(parent);
      if (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1))) return false;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return false;
    }
  }
  return true;
}

export function checkedRoot(input: string) {
  if (!isAbsolute(input)) throw new Error("An absolute dedicated workspace is required");
  const root = realpathSync(input);
  if (!lstatSync(root).isDirectory() ||
      ["/usr", "/bin", "/lib", "/lib64", "/etc", "/proc", "/sys", "/dev"].some((path) =>
        inside(path, root) || inside(root, path))) throw new Error("Invalid dedicated workspace");
  return root;
}

export function scanWorkspace(root: string, sensitive: readonly string[], routine: boolean, permitGitMetadata = false) {
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop()!;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      // Git objects, configuration and history can expose paths outside the working tree.
      const path = resolve(directory, entry.name);
      if (entry.name.toLowerCase() === ".git") {
        if (permitGitMetadata && (entry.isDirectory() || entry.isFile())) continue;
        return false;
      }
      if (!checkPath(root, path, sensitive, routine)) return false;
      if (entry.isDirectory()) pending.push(path);
    }
  }
  return true;
}
