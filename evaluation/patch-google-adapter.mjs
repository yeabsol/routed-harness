import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const pin = "1.8.0";
const baselineHash = "0d621e846d7a06ae2079ce0627591083111e7c6b0d6610d4f9d1271d6af68a08";
const patchedHash = "7c40cada744890d2cc4b325727a5e5defa45ec8c66fe77399558d5df844cb62a";
const helperHash = "379a788197385982eb5486396888181d87eb5b67dd00c5d131b151fd6542be72";
const checkedDependencies = [
  ["api/transform-messages.js", "5654d81fdacdf3f3e9ca9eb89c4dfa71b742b852163ecd49ba38307f876db63e"],
  ["api/google-generative-ai.js", "132f83ecc07c84242f29dee7789dbdc6f6649b7e9c1da51fb81a0cb6ecbac085"],
  ["utils/transcript.js", "f01f0d0350ad47b6b91ce5ff788a3321deb40f3a7ac657cce360a91e1590f74d"],
];
const replacements = [
  ["import { transformMessages } from \"./transform-messages.js\";",
    "import { transformMessages } from \"./transform-messages.js\";\nimport { verifiedForeignSignatureIds } from \"./routed-google-foreign-history.mjs\";"],
  ["    const transformedMessages = transformMessages(conversation, model, normalizeToolCallId);",
    "    const foreignSignatureIds = verifiedForeignSignatureIds(model, conversation, normalizeToolCallId);\n    const transformedMessages = transformMessages(conversation, model, normalizeToolCallId);"],
  ["                    const thoughtSignature = resolveThoughtSignature(isSameProviderAndModel, block.thoughtSignature);",
    "                    const thoughtSignature = resolveThoughtSignature(isSameProviderAndModel, block.thoughtSignature) ??\n                        (foreignSignatureIds.has(block.id) ? \"skip_thought_signature_validator\" : undefined);"],
];

const digest = (data) => createHash("sha256").update(data).digest("hex");
const read = (path) => {
  const info = lstatSync(path);
  if (!info.isFile() || info.nlink !== 1 || realpathSync(path) !== path) throw new Error("Unexpected package file layout");
  return readFileSync(path, "utf8");
};
function replaceFile(path, contents, mode) {
  const temporary = join(dirname(path), ".routed-google-" + randomUUID());
  try {
    writeFileSync(temporary, contents, { flag: "wx", mode });
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}
function checkPackage(root, expected) {
  const pkg = JSON.parse(read(join(root, "package.json")));
  if (pkg.name !== expected || pkg.version !== pin) throw new Error("Expected the pinned " + expected + " package at " + pin);
}

const args = process.argv.slice(2);
const checkOnly = args[0] === "--check";
if (checkOnly) args.shift();
if (args.length !== 1 || args[0].startsWith("-")) throw new Error("Usage: patch-google-adapter.mjs [--check] PI_PACKAGE_ROOT");
const pi = realpathSync(args[0]);
const ai = join(pi, "node_modules", "@earendil-works", "pi-ai");
checkPackage(pi, "@earendil-works/pi-coding-agent");
checkPackage(ai, "@earendil-works/pi-ai");
const dist = join(ai, "dist");
const adapter = join(dist, "api", "google-shared.js");
const helper = join(dist, "api", "routed-google-foreign-history.mjs");
for (const [rel, expected] of checkedDependencies) {
  if (digest(read(join(dist, rel))) !== expected) throw new Error("Pinned adapter dependency hash does not match: " + rel);
}
const source = read(adapter);
const inputHash = digest(source);
const helperSource = readFileSync(new URL("./routed-google-foreign-history.mjs", import.meta.url), "utf8")
  .replaceAll("\r\n", "\n");
if (digest(helperSource) !== helperHash) throw new Error("Correction helper source hash does not match");
if (checkOnly || inputHash === patchedHash) {
  if (inputHash !== patchedHash || digest(read(helper)) !== helperHash) {
    throw new Error("Installed Google adapter correction does not match expected hashes");
  }
} else {
  if (inputHash !== baselineHash) throw new Error("Pinned Google adapter source hash does not match");
  let updated = source;
  for (const [needle, replacement] of replacements) {
    const start = updated.indexOf(needle);
    if (start === -1 || start !== updated.lastIndexOf(needle)) throw new Error("Google adapter patch location is ambiguous");
    updated = updated.replace(needle, replacement);
  }
  if (digest(updated) !== patchedHash) throw new Error("Google adapter patch output hash does not match");
  if (existsSync(helper)) {
    if (digest(read(helper)) !== helperHash) throw new Error("Existing adapter correction helper is not recognized");
  } else {
    replaceFile(helper, helperSource, 0o644);
  }
  replaceFile(adapter, updated, lstatSync(adapter).mode & 0o777);
  if (digest(read(adapter)) !== patchedHash || digest(read(helper)) !== helperHash) {
    throw new Error("Installed Google adapter correction verification failed");
  }
}

console.log(JSON.stringify({ type: "routed_google_adapter", platform: "Pi 1.8.0 with a local Google adapter patch",
  piAi: pin, adapterSha256: patchedHash, helperSha256: helperHash }));
