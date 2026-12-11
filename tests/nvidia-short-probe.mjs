import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { kimi, lightning, lightningValidationModel, nvidiaDefaultPayload, nvidiaUrl } from "../extensions/routing/providers.ts";

const target = process.argv[3];
const models = { kimi, lightning };
if (!Object.hasOwn(models, target)) throw new Error("Unknown NVIDIA probe target");
const modelId = models[target];
const baseUrl = nvidiaUrl;
const endpoint = `${baseUrl}/chat/completions`;
const home = "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent";
const synthetic = process.argv[2] === "offline";
const syntheticLength = synthetic && process.argv[4] === "length";
const maxTokens = target === "lightning" ? 1024 : 64;
if (!synthetic && (process.env.ROUTED_FREE_TIER_CONFIRMED !== "yes" || !process.env.NVIDIA_API_KEY))
  throw new Error("A confirmed free NVIDIA route and an exported key are required");
if (synthetic) process.env.NVIDIA_API_KEY = "offline-placeholder-not-a-key";
if (JSON.parse(readFileSync(`${home}/package.json`, "utf8")).version !== "1.8.0") throw new Error("Expected Pi 1.8.0");
const directory = `/tmp/${target}-probe`;
mkdirSync(directory, { recursive: true });
process.env.PI_OFFLINE = "1";

const result = { type: `${target}-short-native-probe`, synthetic, requests: 0, httpStatus: null, responseMs: null,
  elapsedMs: null, requestBytes: null, streaming: null, requestedModel: modelId, responseModel: null,
  maxOutputTokens: maxTokens, streamUsageRequested: null, providerFinishReason: null, piStopReason: null,
  hasText: false, usage: null, error: null };
const deadline = AbortSignal.timeout(60_000);
let started;
const network = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (new URL(input instanceof Request ? input.url : input).href !== endpoint || result.requests !== 0)
    throw new Error("probe blocked an extra or unexpected endpoint request");
  const serialized = init?.body ?? (input instanceof Request ? await input.clone().text() : "");
  const payload = JSON.parse(serialized);
  if (payload.model !== modelId || !payload.stream || payload.tools?.length || payload.max_tokens !== maxTokens ||
      !nvidiaDefaultPayload(payload) ||
      Buffer.byteLength(serialized) > 8192)
    throw new Error("probe blocked an unexpected payload");
  result.requests++;
  result.requestBytes = Buffer.byteLength(serialized);
  result.streaming = payload.stream;
  result.streamUsageRequested = payload.stream_options?.include_usage === true;
  started = performance.now();
  const signal = AbortSignal.any([deadline, init?.signal ?? (input instanceof Request ? input.signal : new AbortController().signal)]);
  const completion = syntheticLength ? maxTokens : 1;
  const response = synthetic ? new Response(`data: ${JSON.stringify({ id: "synthetic", model: modelId,
    choices: [{ index: 0, delta: syntheticLength ? { reasoning_content: "thinking" } : { content: "OK" },
      finish_reason: syntheticLength ? "length" : "stop" }],
    usage: { prompt_tokens: 15, completion_tokens: completion, total_tokens: 15 + completion } })}\n\ndata: [DONE]\n\n`,
  { headers: { "content-type": "text/event-stream" } }) : await network(input, { ...init, signal, redirect: "error" });
  result.httpStatus = response.status;
  result.responseMs = Math.round(performance.now() - started);
  if (result.httpStatus === 200 && !response.headers.get("content-type")?.includes("text/event-stream"))
    throw new Error("provider returned a response without an SSE stream");
  return response;
};

const sdk = await import(`${home}/dist/index.js`);
const settingsManager = sdk.SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
  cacheWarming: "off", compaction: { enabled: false }, defaultProvider: "nvidia", defaultModel: modelId, defaultThinkingLevel: "low" });
let reportedModel = null;
let reportedUsage = null;
const resourceLoader = new sdk.DefaultResourceLoader({ cwd: directory, agentDir: directory, settingsManager,
  noExtensions: true, noContextFiles: true, noSkills: true, noPromptTemplates: true, noThemes: true,
  disabledBuiltinExtensions: ["mcp"], extensionFactories: [(pi) => {
    pi.on("before_agent_start", () => { pi.setActiveTools([]); return { systemPrompt: "Reply briefly." }; });
    pi.on("before_provider_request", (event, ctx) => {
      if (ctx.model?.id !== modelId || ctx.model.baseUrl !== baseUrl ||
          ctx.model.api !== "openai-completions") { ctx.abort(); throw new Error("Unexpected probe model"); }
      return { ...event.payload, max_tokens: maxTokens };
    });
    pi.on("provider_stream_event", (event) => {
      if (event.data?.model === modelId) reportedModel = modelId;
      const reason = event.data?.choices?.[0]?.finish_reason;
      if (reason != null) result.providerFinishReason = typeof reason === "string" &&
        /^[a-zA-Z0-9_-]{1,40}$/.test(reason) ? reason : "unknown";
      const usage = event.data?.usage ?? event.data?.choices?.[0]?.usage;
      if (usage) reportedUsage = Object.fromEntries(["prompt_tokens", "completion_tokens", "total_tokens"]
        .filter((key) => Number.isSafeInteger(usage[key]) && usage[key] >= 0).map((key) => [key, usage[key]]));
    });
  }] });
await resourceLoader.reload();
// Register the documented alias for this isolated session and omit wire effort overrides.
const model = target === "lightning" ? lightningValidationModel(maxTokens) : undefined;
const { session } = await sdk.createAgentSession({ cwd: directory, agentDir: directory, settingsManager, resourceLoader, model,
  sessionManager: sdk.SessionManager.inMemory(directory) });
const cancel = () => { void session.abort().catch(() => {}); };
try {
  if (session.model?.id !== modelId) throw new Error("probe catalog model mismatch");
  await session.bindExtensions({ mode: "print", onError: () => {} });
  if (!session.extensionRunner.hasHandlers("before_provider_request")) throw new Error("probe guard missing");
  deadline.addEventListener("abort", cancel, { once: true });
  await session.prompt("Reply with only OK.");
  await session.waitForIdle();
  const last = session.agent.state.messages.findLast((message) => message.role === "assistant");
  result.responseModel = reportedModel;
  result.usage = reportedUsage;
  result.piStopReason = last?.stopReason ?? null;
  result.hasText = last?.content.some((part) => part.type === "text" && part.text.trim().length > 0) ?? false;
  if (result.piStopReason !== "stop" || result.requests !== 1 || result.httpStatus !== 200 || !result.hasText ||
      result.responseModel !== modelId || (result.providerFinishReason !== null && result.providerFinishReason !== "stop"))
    result.error = last?.errorMessage ?? "probe returned no completed response";
} catch (error) {
  result.error = error instanceof Error ? error.message : "probe stopped";
} finally {
  deadline.removeEventListener("abort", cancel);
  result.elapsedMs = started === undefined ? null : Math.round(performance.now() - started);
  if (result.error) {
    // Provider error bodies can echo request details. Store only a classification.
    const status = result.httpStatus;
    result.error = result.providerFinishReason === "length" || result.piStopReason === "length" ? "output token limit reached" :
      deadline.aborted || /timed out|timeout/i.test(result.error) ? "request timed out" :
      status === 401 || status === 403 ? "authentication or endpoint permission rejected" :
      status === 400 || status === 422 ? "provider rejected request payload" :
      status === 202 ? "provider returned pending; one-shot probe did not poll" :
      status === 429 ? "provider throttled the request" : status >= 500 ? "provider server or gateway error" :
      status === 404 ? "provider endpoint or model not found" : status === null ? "no HTTP response recorded" :
      "stream or completion did not finish successfully";
  }
  const evidence = JSON.stringify(result, null, 2) + "\n";
  if (!synthetic) writeFileSync("/evidence/probe.json", evidence, { flag: "wx", mode: 0o600 });
  else if (result.requests !== 1 || result.httpStatus !== 200 || result.responseModel !== modelId || result.usage?.prompt_tokens !== 15 ||
      result.providerFinishReason !== (syntheticLength ? "length" : "stop"))
    process.exitCode = 1;
  process.stdout.write(evidence);
  if (result.error) process.exitCode = 1;
  session.dispose();
}
