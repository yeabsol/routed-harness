import assert from "node:assert/strict";
import { lightning, lightningValidationModel, nvidiaUrl } from "../extensions/routing/providers.ts";
const [provider, id, effort] = process.argv.slice(2);
const synthetic = process.env.ROUTED_CANDIDATE_REGRESSION === "yes";
if (synthetic) await import("./mock-candidate-provider.mjs");
else {
  assert(provider === "nvidia" && id === lightning && effort === "low" &&
    process.env.ROUTED_VALIDATION_TARGET === "nvidia-lightning" && process.env.ROUTED_FREE_TIER_CONFIRMED === "yes" &&
    process.env.NVIDIA_API_KEY, "Live SDK validation requires the confirmed NVIDIA Lightning free route");
  const fetchNative = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    assert.equal(new URL(input instanceof Request ? input.url : input).href, `${nvidiaUrl}/chat/completions`);
    return fetchNative(input, { ...init, redirect: "error" });
  };
}
process.env.PI_OFFLINE = "1";
const { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager } =
  await import("/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js");
const cwd = process.cwd();
const agentDir = "/tmp/pi-sdk-validation";
const settingsManager = SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
  cacheWarming: "off", compaction: { enabled: false },
  defaultProvider: provider, defaultModel: id, defaultThinkingLevel: effort });
const resourceLoader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true,
  noSkills: true, noContextFiles: true, noPromptTemplates: true, noThemes: true,
  disabledBuiltinExtensions: ["mcp"], additionalExtensionPaths: ["/source/tests/model-validation.ts"] });
await resourceLoader.reload();
const { session } = await createAgentSession({ cwd, agentDir, settingsManager, resourceLoader,
  model: id === lightning ? lightningValidationModel(8192) : undefined, sessionManager: SessionManager.inMemory(cwd) });
try {
  const errors = [];
  await session.bindExtensions({ mode: "print", onError: (event) => { errors.push(event.error); console.error(event.error); } });
  assert(session.extensionRunner.hasHandlers("before_provider_request"));
  assert.equal(session.model?.provider, provider);
  assert.equal(session.model?.id, id);
  let prompt = "";
  for await (const chunk of process.stdin) prompt += chunk;
  await session.prompt(prompt);
  await session.waitForIdle();
  assert.equal(errors.length, 0, "Pi validation extension reported an error");
} finally {
  session.dispose();
}
