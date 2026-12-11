import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager }
  from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
import { flashLite, lightning, nvidiaDefaultPayload, nvidiaUrl } from "../extensions/routing/providers.ts";

const root = mkdtempSync("/tmp/flash-lite-lightning-");
const policy = JSON.parse(readFileSync(new URL("../policy/routing.flash-lite-lightning.v1.json", import.meta.url), "utf8"));
for (const model of policy.models) model.availability = "validated"; // Synthetic only.
Object.assign(process.env, { PI_OFFLINE: "1", ROUTED_SCOPE_CLASS: "routine", ROUTED_NVIDIA_RPM: "2", ROUTED_NVIDIA_RPD: "10",
  ROUTED_FREE_MODELS: `google/${flashLite},nvidia/${lightning}`, GEMINI_API_KEY: "offline-placeholder-not-a-key",
  NVIDIA_API_KEY: "offline-placeholder-not-a-key" });

for (const [mode, scope] of [["B", "routine"], ["Best", "sensitive"]]) {
  const cwd = `${root}/${mode}`, agentDir = `${root}/agent-${mode}`;
  mkdirSync(cwd);
  const models = mode === "B" ? policy.models.filter((model) => model.id === lightning) : policy.models;
  const policyPath = `${root}/${mode}.json`;
  writeFileSync(policyPath, JSON.stringify({ ...policy, models }));
  Object.assign(process.env, { ROUTED_SCOPE_ROOT: cwd, ROUTED_SCOPE_CLASS: scope, ROUTED_POLICY_FILE: policyPath });
  const settingsManager = SettingsManager.inMemory({ defaultProvider: "google", defaultModel: flashLite,
    retry: { enabled: false }, provider: { maxRetries: 0 }, cacheWarming: "off", compaction: { enabled: false } });
  const loader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true, noSkills: true,
    noContextFiles: true, noPromptTemplates: true, noThemes: true, disabledBuiltinExtensions: ["mcp"],
    additionalExtensionPaths: ["/source/extensions/routing/session.ts"] });
  await loader.reload();
  const { session } = await createAgentSession({ cwd, agentDir, resourceLoader: loader, settingsManager,
    sessionManager: SessionManager.inMemory(cwd) });
  let calls = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls++;
    const endpoint = url instanceof Request ? url.url : String(url);
    if (mode === "Best") {
      assert(endpoint.startsWith("https://generativelanguage.googleapis.com/") && endpoint.includes(flashLite));
      const chunk = { modelVersion: flashLite, candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "OK" }] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 1, totalTokenCount: 21 } };
      return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
    }
    assert.equal(endpoint, `${nvidiaUrl}/chat/completions`);
    const payload = JSON.parse(init?.body ?? await url.clone().text());
    assert.equal(payload.model, lightning);
    assert(nvidiaDefaultPayload(payload));
    const chunk = { id: "fixture", model: lightning, choices: [{ index: 0, finish_reason: "stop", delta: { content: "OK" } }],
      usage: { prompt_tokens: 20, completion_tokens: 1, total_tokens: 21 } };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
  };
  try {
    const errors = [];
    await session.bindExtensions({ mode: "print", onError: (event) => errors.push(event.error) });
    await session.prompt("Reply briefly.");
    await session.waitForIdle();
    assert.deepEqual(errors, []);
    assert.equal(calls, 1);
    assert.equal(session.agent.state.messages.findLast((message) => message.role === "assistant")?.stopReason, "stop");
  } finally { globalThis.fetch = original; session.dispose(); }
}
console.log("PASS Frozen-policy Lightning registration and pinned dispatch; Best uses Flash-Lite for the sensitive floor");
