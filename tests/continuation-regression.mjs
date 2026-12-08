// Offline regression against the pinned Pi lifecycle, not a live provider test.
// Run only in the existing image with --network none; synthetic traces stay in /tmp.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import {
  createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager,
} from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
import { AssistantMessageEventStream } from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/node_modules/@earendil-works/pi-ai/dist/utils/event-stream.js";

process.env.PI_OFFLINE = "1";
// Deliberately fake auth, only to satisfy local auth checks. No network is permitted.
process.env.GROQ_API_KEY = "offline-placeholder-not-a-key";
process.env.OPENROUTER_API_KEY = "offline-placeholder-not-a-key";
const root = mkdtempSync("/tmp/continuation-regression-");
const catalog = JSON.parse(readFileSync("/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/node_modules/@earendil-works/pi-ai/dist/providers/data/groq.json", "utf8"));
const model = Object.values(catalog).flatMap(Object.values).find((m) => m.id === "openai/gpt-oss-20b");
const nonce = "OFFLINE-SYNTHETIC-NONCE";

async function run(legacy) {
  const agentDir = `${root}/${legacy ? "legacy" : "fixed"}`;
  process.env.ROUTED_TRACE = `${agentDir}.jsonl`;
  const settingsManager = SettingsManager.inMemory({ retry: { enabled: false } });
  const loader = new DefaultResourceLoader({
    cwd: "/tmp", agentDir, settingsManager,
    noExtensions: true, noSkills: true, noPromptTemplates: true,
    noThemes: true, noContextFiles: true, disabledBuiltinExtensions: ["mcp"],
    additionalExtensionPaths: legacy ? [] : ["/source/tests/mid-run-switch.ts"],
    extensionFactories: legacy ? [(pi) => {
      pi.on("turn_end", () => ({ continue: true }));
    }] : [],
  });
  await loader.reload();
  const { session } = await createAgentSession({
    cwd: "/tmp", agentDir, settingsManager, resourceLoader: loader,
    sessionManager: SessionManager.inMemory("/tmp"), model, thinkingLevel: "low", tools: [],
  });
  const errors = [];
  await session.bindExtensions({ mode: "print", onError: (e) => errors.push(e) });
  const sessionId = session.sessionManager.getSessionId();
  const requests = [];
  session.agent.streamFunction = (selected, context, options) => {
    requests.push({ provider: selected.provider, model: selected.id, effort: options.reasoning });
    const index = requests.length;
    assert(index <= 2, "Continuation must be bounded to two calls");
    if (index === 2) {
      assert(context.messages.some((m) => m.role === "assistant" && m.content.some((p) => p.type === "text" && p.text === `FOUNDATION_FIRST ${nonce}`)), "Original response must remain in context");
      assert.equal(context.messages.at(-1).role, "user", "Native follow-up must make context runnable");
    }
    const stream = new AssistantMessageEventStream();
    queueMicrotask(async () => {
      await options.onProviderStreamEvent?.({ usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } }, selected);
      const message = {
        role: "assistant", api: selected.api, provider: selected.provider, model: selected.id,
        content: [{ type: "text", text: `FOUNDATION_${index === 1 ? "FIRST" : "SECOND"} ${nonce}` }],
        usage: { input: 10, output: 2, cacheRead: 0, cacheWrite: 0, totalTokens: 12,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        stopReason: "stop", timestamp: Date.now(),
      };
      stream.push({ type: "start", partial: message });
      stream.push({ type: "done", reason: "stop", message });
      stream.end();
    });
    return stream;
  };
  try {
    await session.prompt(`Two-response continuity test. Original nonce: ${nonce}`);
    await session.waitForIdle();
    assert.equal(session.sessionManager.getSessionId(), sessionId);
    if (legacy) {
      assert.equal(requests.length, 1);
      assert(errors.some((e) => e.error.includes("requested continuation without runnable model context")));
    } else {
      assert.deepEqual(errors, []);
      assert.deepEqual(requests, [
        { provider: "groq", model: "openai/gpt-oss-20b", effort: "low" },
        { provider: "openrouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free", effort: "medium" },
      ]);
      const result = spawnSync(process.execPath, ["/source/tests/verify-switch.mjs", process.env.ROUTED_TRACE, nonce], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    }
  } finally {
    session.dispose();
  }
}

await run(true);
console.log("PASS offline: reproduced bare turn_end continuation rejection in actual Pi 1.8.0.");
await run(false);
console.log("PASS offline: corrected extension made exactly two synthetic calls in one Pi session; unchanged verifier passed. No provider inference executed.");
