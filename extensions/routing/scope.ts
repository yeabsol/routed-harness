import { lstatSync, readdirSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export type WorkspaceRejection =
  "root-unconfigured" | "cwd-mismatch" | "protected-component" | "git-metadata" |
  "symlink" | "hardlink-or-special" | "filesystem-error";

export type WorkspaceAdmission = { permitGitMetadata?: boolean; opaqueSymlinks?: boolean };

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

export function workspaceRejection(root: string | undefined, cwd: string, sensitive: readonly string[], routine: boolean,
  { permitGitMetadata, opaqueSymlinks }: WorkspaceAdmission = {}): WorkspaceRejection | undefined {
  if (!root) return "root-unconfigured";
  try {
    if (realpathSync(cwd) !== root) return "cwd-mismatch";
    if (routine && isSensitive(root, sensitive)) return "protected-component";
    const pending = [root];
    while (pending.length) {
      const directory = pending.pop()!;
      // Revalidate queued directories before enumerating them. Opaque links are never queued.
      if (!lstatSync(directory).isDirectory() || realpathSync(directory) !== directory) return "filesystem-error";
      for (const name of readdirSync(directory)) {
        const path = resolve(directory, name);
        if (routine && isSensitive(relative(root, path), sensitive)) return "protected-component";
        const stat = lstatSync(path);
        // Git objects, configuration and history remain opaque even in file-tool-only workspaces.
        if (name.toLowerCase() === ".git") {
          if (!permitGitMetadata || !(stat.isDirectory() || (stat.isFile() && stat.nlink === 1))) return "git-metadata";
          continue;
        }
        if (stat.isSymbolicLink()) {
          if (!opaqueSymlinks) return "symlink";
          continue; // Never resolve or traverse the target. Every file tool still calls checkPath.
        }
        if (stat.isDirectory()) pending.push(path);
        else if (!stat.isFile() || stat.nlink !== 1) return "hardlink-or-special";
      }
    }
  } catch {
    return "filesystem-error";
  }
}

export function scanWorkspace(root: string, sensitive: readonly string[], routine: boolean, permitGitMetadata = false) {
  return workspaceRejection(root, root, sensitive, routine, { permitGitMetadata }) === undefined;
}
