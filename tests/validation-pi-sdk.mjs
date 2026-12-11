// Network-disabled regression only. Live validation still uses the pinned Pi CLI.
import assert from "node:assert/strict";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager }
  from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
await import("./mock-candidate-provider.mjs");

const [provider, id, effort] = process.argv.slice(2);
const cwd = process.cwd();
const agentDir = "/tmp/pi-synthetic-validation";
const settingsManager = SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
  cacheWarming: "off", compaction: { enabled: false },
  defaultProvider: provider, defaultModel: id, defaultThinkingLevel: effort });
const resourceLoader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true,
  noSkills: true, noContextFiles: true, noPromptTemplates: true, noThemes: true,
  disabledBuiltinExtensions: ["mcp"], additionalExtensionPaths: ["/source/tests/model-validation.ts"] });
await resourceLoader.reload();
const { session } = await createAgentSession({ cwd, agentDir, settingsManager, resourceLoader,
  sessionManager: SessionManager.inMemory(cwd) });
try {
  await session.bindExtensions({ mode: "print", onError: (event) => console.error(event.error) });
  assert(session.extensionRunner.hasHandlers("before_provider_request"));
  assert.equal(session.model?.provider, provider);
  assert.equal(session.model?.id, id);
  let prompt = "";
  for await (const chunk of process.stdin) prompt += chunk;
  await session.prompt(prompt);
  await session.waitForIdle();
} finally {
  session.dispose();
}
