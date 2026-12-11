// Print the reviewable 5 × 3 matrix. This program never executes Harbor.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const heldout = readFileSync(new URL("../HELDOUT.md", import.meta.url), "utf8");
const ids = [...heldout.matchAll(/^\d+\. \[([\w-]+)\]\(https:\/\/hub\.harborframework\.com\/tasks\/swe-rebench\/\1\)\r?$/gm)]
  .map((match) => match[1]);
assert.equal(ids.length, 5);
assert.equal(new Set(ids).size, 5);
const nvidia = "--allow-agent-host integrate.api.nvidia.com";
const google = "--allow-agent-host generativelanguage.googleapis.com";
const useLegacyPair = process.argv.includes("--legacy-kimi");
const allowedHosts = { A: useLegacyPair ? nvidia : google, B: useLegacyPair ? google : nvidia, Best: `${nvidia} ${google}` };
// Give Best first access to both quota pools while routing still needs either.
for (const mode of useLegacyPair ? ["A", "B", "Best"] : ["Best", "B", "A"])
  for (const id of ids)
    console.log(`PYTHONPATH="$PWD" PYTHONDONTWRITEBYTECODE=1 harbor run -t swe-rebench/${id} -a evaluation.harbor_agent:RoutedPi --ak evaluation_mode=${mode} ${allowedHosts[mode]} --mounts "\${ROUTED_EVAL_MOUNTS:?Set the shared quota mount}" --jobs-dir runs/heldout -n 1 -k 1 --max-retries 0`);
