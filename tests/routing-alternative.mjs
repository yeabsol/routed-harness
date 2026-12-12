import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager }
  from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
import { flashLite, kimi } from "../extensions/routing/providers.ts";

const tmp = mkdtempSync("/tmp/alternative-policy-");
const policy = JSON.parse(readFileSync(new URL("../policy/routing.alternative.v1.json", import.meta.url), "utf8"));
const draft = `${tmp}/draft.json`, enabled = `${tmp}/fixture.json`;
writeFileSync(draft, JSON.stringify(policy));
for (const model of policy.models) model.availability = "validated"; // synthetic only
writeFileSync(enabled, JSON.stringify(policy));
const commands = `${tmp}/commands.json`;
writeFileSync(commands, JSON.stringify({ failure: { kind: "test", argv: ["/bin/sh", "-c", "exit 1"] } }));
Object.assign(process.env, { PI_OFFLINE: "1", GEMINI_API_KEY: "offline-placeholder-not-a-key",
  NVIDIA_API_KEY: "offline-placeholder-not-a-key", ROUTED_FREE_MODELS: `google/${flashLite},nvidia/${kimi}`,
  ROUTED_COMMANDS_FILE: commands, ROUTED_NVIDIA_RPM: "2", ROUTED_NVIDIA_RPD: "10", ROUTED_SCOPE_CLASS: "routine" });

async function run(name, { provisional = false, off = false } = {}) {
  const cwd = `${tmp}/${name}`, agentDir = `${tmp}/agent-${name}`;
  mkdirSync(cwd);
  process.env.ROUTED_SCOPE_ROOT = cwd;
  process.env.ROUTED_POLICY_FILE = provisional ? draft : enabled;
  const settingsManager = SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
    defaultProvider: "google", defaultModel: flashLite, cacheWarming: "off", compaction: { enabled: false } });
  const loader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true, noSkills: true,
    noContextFiles: true, noPromptTemplates: true, noThemes: true, disabledBuiltinExtensions: ["mcp"],
    additionalExtensionPaths: ["/source/extensions/routing/session.ts"] });
  await loader.reload();
  const { session } = await createAgentSession({ cwd, agentDir, resourceLoader: loader, settingsManager,
    sessionManager: SessionManager.inMemory(cwd) });
  const errors = [], notifications = [], wire = [];
  await session.bindExtensions({ mode: "print", onError: (event) => errors.push(event.error) });
  const context = session.extensionRunner.createCommandContext();
  const ui = new Proxy(context.ui, { get: (target, field) => field === "notify" ?
    (message) => notifications.push(message) : Reflect.get(target, field) });
  const callCommand = (id) => {
    const command = session.extensionRunner.getCommand(id);
    return (command.handler ?? command.command?.handler)("", { ...context, ui });
  };
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const endpoint = url instanceof Request ? url.url : String(url);
    const payload = JSON.parse(init?.body ?? await url.clone().text());
    wire.push({ endpoint, payload });
    if (endpoint.startsWith("https://generativelanguage.googleapis.com/")) {
      assert(endpoint.includes(flashLite));
      return new Response(`data: ${JSON.stringify({ modelVersion: flashLite, candidates: [{ finishReason: "STOP",
        content: { role: "model", parts: [{ functionCall: { name: "routing_check", args: { id: "failure" } } }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 4, totalTokenCount: 104 } })}\n\n`,
      { headers: { "content-type": "text/event-stream" } });
    }
    assert.equal(endpoint, "https://integrate.api.nvidia.com/v1/chat/completions");
    assert.equal(payload.model, kimi);
    assert.equal(payload.reasoning_effort, undefined);
    if (!off) assert(payload.messages.some((message) => message.role === "tool" && message.content.includes("Exit status: 1")));
    return new Response(`data: ${JSON.stringify({ id: "fixture", model: kimi, choices: [{ index: 0,
      delta: { content: "NVIDIA followup completed" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 105, completion_tokens: 5, total_tokens: 110 } })}\n\ndata: [DONE]\n\n`,
    { headers: { "content-type": "text/event-stream" } });
  };
  try {
    if (off) await callCommand("route-off");
    await session.prompt("Run the native fixture.");
    await session.waitForIdle();
    const before = JSON.stringify(session.sessionManager.getEntries());
    const requestsBefore = wire.length;
    await callCommand("route");
    assert.equal(JSON.stringify(session.sessionManager.getEntries()), before);
    assert.equal(wire.length, requestsBefore);
    return { errors, wire, notifications, records: session.sessionManager.getEntries()
      .filter((item) => item.customType === "routing-economics").map((item) => item.data) };
  } finally { globalThis.fetch = original; session.dispose(); }
}
const refused = await run("provisional", { provisional: true });
assert.equal(refused.wire.length, 0);
const escalation = await run("escalation");
assert.deepEqual(escalation.errors, []);
assert.equal(escalation.wire.length, 2);
assert(escalation.records.some((item) => item.type === "policy_decision" && item.features.failedTest &&
  item.decision.model === `nvidia/${kimi}`));
assert(escalation.records.some((item) => item.type === "usage" && item.observed?.prompt === 105 &&
  item.billedUsd === null && item.observed.read === null && item.decisionId != null));
const pinned = await run("disabled", { off: true });
assert.deepEqual(pinned.errors, []);
assert.equal(pinned.wire.length, 1);
assert.equal(pinned.wire[0].payload.model, kimi);
assert(pinned.notifications.some((item) => item.includes("Pinned A cold-input counterfactual") && item.includes("Commercial reference estimates")));
console.log("PASS Provisional pair blocks; Flash-Lite escalates to native Kimi; route-off pins safely and route reports the counterfactual");
