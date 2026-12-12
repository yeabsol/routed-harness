import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager }
  from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
import { TaskSignals } from "../extensions/routing/signals.ts";
import { parsePolicy } from "../extensions/routing/policy.ts";

const base = "/source/policy/routing.flash-lite-lightning.";
const policy = parsePolicy(readFileSync(base + "experimental.v2.json", "utf8"));
const signals = new TaskSignals(policy);
signals.approveFile("one", "read");
signals.fileResult("one", "read", false);
signals.fileResult("one", "read", true); // Duplicate delivery cannot turn success into failure.
signals.completeTurn(true);
signals.approveFile("one", "read");
signals.fileResult("one", "read", true);
signals.fileResult("blocked", "read", true);
signals.completeTurn(true);
assert.equal(signals.fileSignal.failedTurns, 0);
signals.approveFile("aborted", "edit");
signals.fileResult("aborted", "edit", true);
signals.completeTurn(false);
assert.equal(signals.fileSignal.failedTurns, 0);
for (const id of ["read-2", "read-3"]) {
  signals.approveFile(id, "read");
  signals.fileResult(id, "read", true);
}
signals.completeTurn(true);
assert.equal(signals.fileSignal.failedTurns, 1);
assert.equal(signals.fileSignal.floorActive, false);

const nvidia = "nvidia/nemotron-3.5-lightning-30b-a3b";
const google = "gemini-3.1-flash-lite";
async function run(label, version, paths, scope = "routine", approved = true) {
  const root = mkdtempSync("/tmp/routed-file-errors-");
  const cwd = root + "/task";
  mkdirSync(cwd);
  writeFileSync(cwd + "/plain.txt", "safe synthetic file");
  Object.assign(process.env, { PI_OFFLINE: "1", NVIDIA_API_KEY: "offline-placeholder-nvidia",
    GEMINI_API_KEY: "offline-placeholder-google", ROUTED_FREE_MODELS: "nvidia/" + nvidia + ",google/" + google,
    ROUTED_POLICY_FILE: base + (version === 2 ? "experimental.v2.json" : "v1.json"),
    ROUTED_SCOPE_ROOT: cwd, ROUTED_SCOPE_CLASS: scope, ROUTED_EVAL_FILE_TOOLS_ONLY: "yes",
    ROUTED_CORRECTED_BEST: "yes", ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED: approved ? "yes" : "no",
    ROUTED_NVIDIA_RPM: "30", ROUTED_NVIDIA_RPD: "60", ROUTED_TRIAL_CALL_LIMIT: "60" });
  const settingsManager = SettingsManager.inMemory({ retry: { enabled: false }, compaction: { enabled: false },
    cacheWarming: "off", provider: { maxRetries: 0 } });
  const agentDir = root + "/agent";
  const loader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true, noSkills: true,
    noContextFiles: true, noThemes: true, noPromptTemplates: true,
    disabledBuiltinExtensions: ["mcp"], additionalExtensionPaths: ["/source/extensions/routing/session.ts"] });
  await loader.reload();
  const { session } = await createAgentSession({ cwd, agentDir, resourceLoader: loader, settingsManager,
    sessionManager: SessionManager.inMemory(cwd) });
  const seen = [], errors = [];
  const fetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const isGoogle = (url instanceof Request ? url.url : String(url)).includes("generativelanguage.googleapis.com");
    const wire = JSON.parse(init?.body ?? await url.clone().text());
    const index = seen.length;
    const path = paths[index];
    const id = "file_tool_" + index;
    seen.push({ model: isGoogle ? google : wire.model, effort: wire.generationConfig?.thinkingConfig?.thinkingLevel });
    const part = path ? { functionCall: { id, name: "read", args: { path } } } : { text: "Synthetic fixture complete." };
    const chunk = isGoogle ? { modelVersion: google, candidates: [{ finishReason: "STOP",
      content: { role: "model", parts: [part] } }],
      usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 2, totalTokenCount: 32 } } :
      { id: "file-fixture", model: wire.model, choices: [{ index: 0,
        delta: path ? { tool_calls: [{ index: 0, id, type: "function",
          function: { name: "read", arguments: JSON.stringify({ path }) } }] } : { content: "Synthetic fixture complete." },
        finish_reason: path ? "tool_calls" : "stop" }],
        usage: { prompt_tokens: 30, completion_tokens: 2, total_tokens: 32 } };
    return new Response("data: " + JSON.stringify(chunk) + (isGoogle ? "\n\n" : "\n\ndata: [DONE]\n\n"),
      { headers: { "content-type": "text/event-stream" } });
  };
  try {
    await session.bindExtensions({ mode: "print", onError: (event) => errors.push(String(event.error)) });
    try { await session.prompt("Synthetic fixture " + label); await session.waitForIdle(); }
    catch (error) { errors.push(String(error)); }
    return { seen, errors, traces: session.sessionManager.getEntries()
      .filter((event) => event.customType === "routing-economics").map((event) => event.data) };
  } finally { globalThis.fetch = fetch; session.dispose(); }
}
const tested = await run("repeated", 2, [
  "missing-one.txt", "missing-two.txt", "missing-at-tier2.txt", "plain.txt", "plain.txt", "plain.txt",
  "missing-again.txt", "missing-again-2.txt",
]);
assert.deepEqual(tested.errors, []);
assert.deepEqual(tested.seen.map((x) => x.model), [nvidia, nvidia, google, google, google, google, nvidia, nvidia, google]);
assert(tested.seen.filter((x) => x.model === google).every((x) => x.effort === "HIGH"));
const active = tested.traces.filter((event) => event.type === "policy_decision" && event.fileErrors?.floorActive);
assert.equal(active.filter((event) => event.decision.action === "switch").length, 2);
assert(active.every((event) => event.requiredTier === 2 && event.fileErrors.requiredEffort === "high"));
assert(active.some((event) => event.fileErrors.failedTurns === 2));
const denied = await run("blocked", 2, ["../secret.txt", "../another.txt"]);
assert.deepEqual(denied.errors, []);
assert.deepEqual(denied.seen.map((x) => x.model), [nvidia, nvidia, nvidia]);
assert(denied.traces.filter((event) => event.type === "policy_decision").every((event) => event.fileErrors.failedTurns === 0));
const legacy = await run("legacy", 1, ["missing-one.txt", "missing-two.txt"]);
assert.deepEqual(legacy.seen.map((x) => x.model), [nvidia, nvidia, nvidia]);
assert(legacy.traces.every((event) => !Object.hasOwn(event, "fileErrors")));
assert.equal((await run("unauthorized", 2, [], "routine", false)).seen.length, 0);
const sensitive = await run("sensitive", 2, ["plain.txt", "plain.txt", "plain.txt"], "sensitive");
assert.deepEqual(sensitive.seen.map((x) => x.model), [google, google, google, google], JSON.stringify(sensitive.traces));
console.log("PASS experimental file failures escalate, deduplicate, recover, and retain sensitive and authorization floors");
