import assert from "node:assert/strict";
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { flashLite, kimi, lightning } from "../extensions/routing/providers.ts";
import { observedUsage, parsePricing, profileFor, referenceCost } from "../extensions/routing/economics.ts";
import { spawn, spawnSync } from "node:child_process";
import { validationRequestLimit } from "./validation-protocol.ts";

const base = "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent";
const [target = "offline", mode = "smoke"] = process.argv.slice(2);
const pins = { google: "gemini-4-hydrogen", openrouter: "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google-flash-lite": flashLite, "nvidia-kimi": kimi, "nvidia-lightning": lightning };
const nativeProvider = target === "nvidia-kimi" || target === "nvidia-lightning" ? "nvidia" : target === "google-flash-lite" ? "google" : target;
const candidate = nativeProvider === "nvidia" || target === "google-flash-lite";
const effort = nativeProvider === "nvidia" ? "low" : "high";
const requestLimit = validationRequestLimit(target, mode);
let codingWorkspace;
const secrets = [process.env.GEMINI_API_KEY, process.env.OPENROUTER_API_KEY, process.env.NVIDIA_API_KEY].filter(Boolean);
const redact = (text) => secrets.reduce((s, key) => s.split(key).join("[REDACTED]"), String(text));
const save = (name, value) => writeFileSync(`/evidence/${name}`, redact(JSON.stringify(value, null, 2)) + "\n");
const readTrace = (path) => readFileSync(path, "utf8").trim().split(/\r?\n/).map(JSON.parse);

function assertProviderSucceeded(records, exit, provider) {
  let request = 0;
  for (const event of records) {
    if (event.type === "validation_request") request = event.request;
    if (event.type === "validation_http" && Number.isInteger(event.status) && event.status >= 400) {
      const where = request === 1 ? "opening request" : request > 1 ? `request ${request}` : "request";
      assert.fail(`${provider} HTTP ${event.status} on ${where}`);
    }
  }
  const limit = records.find((event) => event.type === "validation_request_limit");
  if (limit) assert.fail(`Validation request limit (${limit.limit}) reached before request ${limit.request}`);
  const block = records.find((event) => event.type === "validation_quota_blocked");
  if (block) assert.fail(`Validation quota guard blocked request ${block.request}: ${block.reason}`);
  assert.equal(exit.code, 0, `Pi exited with code ${exit.code ?? "unknown"}${exit.signal ? ` (${exit.signal})` : ""}; inspect sanitized evidence`);
  const failed = records.find((r) => r.type === "call_end" && ["error", "aborted"].includes(r.stopReason));
  if (failed) assert.fail(`Pi recorded a provider error or abort on call ${failed.call}; inspect sanitized evidence`);
}

async function offline() {
  const req = createRequire(`${base}/package.json`);
  const { createJiti } = req("jiti");
  const { captureCalls } = await createJiti(import.meta.url).import("/source/extensions/foundation.ts");
  const dir = mkdtempSync("/tmp/usage-regression-");
  const trace = `${dir}/trace.jsonl`, handlers = new Map();
  const pi = { on: (name, fn) => handlers.set(name, fn), getThinkingLevel: () => "high" };
  captureCalls(pi, trace);
  let aborts = 0;
  const ctx = { model: { provider: "google", id: pins.google }, sessionManager: { getSessionId: () => "OFFLINE" }, abort: () => { aborts++; } };
  handlers.get("session_start")({}, ctx); handlers.get("turn_start")({}, ctx);
  handlers.get("provider_stream_event")({ data: { modelVersion: "gemini-4-hydrogen-test", usageMetadata: {
    promptTokenCount: 12, candidatesTokenCount: 4, thoughtsTokenCount: 3, totalTokenCount: 19,
    cachedContentTokenCount: 0, arbitrarySecret: "must-not-be-retained",
  } } });
  handlers.get("provider_stream_event")({ data: { usageMetadata: { promptTokenCount: 12 } } });
  handlers.get("provider_stream_event")({ data: { usage: { prompt_tokens: 12, completion_tokens: 7, cost: 0 } } });
  handlers.get("message_end")({ message: { role: "assistant", provider: "google", model: pins.google,
    thinkingLevel: "high", usage: { input: 12, output: 7, reasoning: 3, cacheRead: 0, cacheWrite: 0,
      totalTokens: 19, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, totalFromProvider: false } },
    content: [{ type: "text", text: "OFFLINE" }], stopReason: "stop" } });
  const end = readTrace(trace).find((r) => r.type === "call_end");
  assert.equal(end.rawProviderUsage[0].usage.cachedContentTokenCount, 0);
  assert(!("cachedContentTokenCount" in end.rawProviderUsage[1].usage));
  assert(!("arbitrarySecret" in end.rawProviderUsage[0].usage));
  assert.equal(end.rawProviderUsage[2].usage.cost, 0);
  assert.equal(end.usage.output, 7); // reasoning is already included, never add 3 again
  assert.equal(end.costProvenance.actualBilledTotal, null);
  assert(end.responseModels.includes("gemini-4-hydrogen-test"));
  const driver = await createJiti(import.meta.url).import("/source/tests/model-validation.ts");
  const driverHandlers = new Map();
  process.env.ROUTED_TRACE = `${dir}/driver.jsonl`;
  process.env.ROUTED_VALIDATION_WORK = `${dir}/work`;
  driver.default({ ...pi, on: (name, fn) => driverHandlers.set(name, fn) });
  const payload = { model: pins.google, contents: [{ role: "user", parts: [{ text: "public fixture" }] }],
    config: { systemInstruction: "native system", thinkingConfig: { thinkingLevel: "HIGH" } } };
  const bounded = driverHandlers.get("before_provider_request")({ payload }, ctx);
  assert.deepEqual(bounded.contents, payload.contents);
  assert.equal(bounded.config.systemInstruction, payload.config.systemInstruction);
  assert.equal(bounded.config.maxOutputTokens, 8192);
  const openrouterPayload = { model: pins.openrouter, messages: [{ role: "user", content: "fixture" }], reasoning: { effort: "high" } };
  const freeRequest = driverHandlers.get("before_provider_request")({ payload: openrouterPayload },
    { ...ctx, model: { provider: "openrouter", id: pins.openrouter } });
  assert.deepEqual(freeRequest.messages, openrouterPayload.messages);
  assert.deepEqual(freeRequest.provider.max_price, { prompt: 0, completion: 0, request: 0 });
  const guard = driverHandlers.get("tool_call");
  assert.equal(guard({ toolName: "bash", input: { command: "env" } }).block, true);
  assert.equal(guard({ toolName: "read", input: { path: "../outside" } }).block, true);
  assert.equal(guard({ toolName: "read", input: { path: "input.json" } }), undefined);
  for (let i = 2; i < 8; i++) driverHandlers.get("before_provider_request")({ payload }, ctx);
  assert.throws(() => driverHandlers.get("before_provider_request")({ payload }, ctx), /request limit/);
  assert.equal(aborts, 1, "Request cap must abort native generation, not just throw an extension error");
  for (const [validationTarget, provider, id, api, baseUrl] of [
    ["nvidia-lightning", "nvidia", lightning, "openai-completions", "https://integrate.api.nvidia.com/v1"],
    ["google-flash-lite", "google", flashLite, "google-generative-ai", "https://generativelanguage.googleapis.com/v1beta"],
  ]) {
    Object.assign(process.env, { ROUTED_VALIDATION_TARGET: validationTarget, ROUTED_VALIDATION_MODE: "coding",
      ROUTED_CANDIDATE_REGRESSION: "yes" });
    const codingHandlers = new Map();
    driver.default({ ...pi, on: (name, fn) => codingHandlers.set(name, fn) });
    const before = codingHandlers.get("before_provider_request");
    const modelCtx = { ...ctx, model: { provider, id, api, baseUrl } };
    const request = { payload: { ...payload, model: id } };
    for (let i = 0; i < 20; i++) assert.equal(before(request, modelCtx).model, id);
    assert.throws(() => before(request, modelCtx), /request limit/);
    assert.equal(validationRequestLimit(validationTarget, "smoke"), 8);
  }
  assert.equal(aborts, 3, "Both candidate coding guards must abort request 21");
  delete process.env.ROUTED_CANDIDATE_REGRESSION;
  Object.assign(process.env, { ROUTED_VALIDATION_TARGET: "nvidia-lightning", ROUTED_NVIDIA_RPM: "8", ROUTED_NVIDIA_RPD: "2" });
  const pacedHandlers = new Map();
  driver.default({ ...pi, on: (name, fn) => pacedHandlers.set(name, fn) });
  const paced = pacedHandlers.get("before_provider_request");
  const nvidiaCtx = { ...ctx, model: { provider: "nvidia", id: lightning, api: "openai-completions",
    baseUrl: "https://integrate.api.nvidia.com/v1" } };
  const pacedRequest = { payload: { model: lightning } };
  await paced(pacedRequest, nvidiaCtx);
  await paced(pacedRequest, nvidiaCtx);
  await assert.rejects(paced(pacedRequest, nvidiaCtx), /provider-daily-quota/);
  assert.throws(() => assertProviderSucceeded([
    { type: "validation_request", request: 1 },
    { type: "validation_http", status: 503 },
    { type: "call_end", call: 1, stopReason: "error" },
  ], { code: 0 }, "Google"), /Google HTTP 503 on opening request/);
  assert.throws(() => assertProviderSucceeded([
    { type: "call_end", call: 1, stopReason: "error" },
  ], { code: 0 }), /provider error or abort on call 1/);
  assertProviderSucceeded([{ type: "validation_http", status: 200 }], { code: 0 });
  console.log("PASS: offline numeric Google/OpenAI usage capture, absent versus zero, model version and cost provenance.");
  console.log("PASS: validation driver retains native context and enforces fixture scope/output/request bounds.");
}

async function interactions() {
  // One transport diagnostic only: not Pi, not a full-opening/tool/coding validation.
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
    headers: { "Content-Type": "application/json", "Api-Revision": "2026-05-20",
      "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ model: pins.google, input: "Reply exactly INTERACTIONS_OK.", store: false,
      generation_config: { thinking_level: "low", max_output_tokens: 1024 } }),
  });
  if (!response.ok) {
    save("interactions.json", { diagnosticOnly: true, status: response.status, freeTierUserAttested: true });
    assert.fail(`Google Interactions HTTP ${response.status}`);
  }
  const body = await response.json();
  const text = body.output_text ?? (body.steps ?? []).filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
  const usage = Object.fromEntries(Object.entries(body.usage ?? {}).filter(([, v]) => typeof v === "number"));
  save("interactions.json", { diagnosticOnly: true, status: response.status, model: body.model ?? null,
    interactionStatus: body.status ?? null, text, usage, actualBilledTotal: null,
    freeTierUserAttested: true, piCompatibility: "not tested by this probe" });
  assert(response.ok && body.status === "completed" && text.trim() === "INTERACTIONS_OK", "Interactions probe failed/incomplete");
  assert(Object.values(usage).some((v) => v > 0), "No numeric Interactions usage reported");
  console.log("PASS: direct Interactions diagnostic only; Pi still uses generateContentStream.");
}

const invoiceTests = `import test from 'node:test'; import assert from 'node:assert/strict';
import { totalCents } from './invoice.mjs';
test('empty',()=>assert.equal(totalCents([]),0));
test('quantities and integer cents',()=>assert.equal(totalCents([{unitCents:125,quantity:3},{unitCents:99,quantity:2}]),573));
test('zero quantity',()=>assert.equal(totalCents([{unitCents:50,quantity:0}]),0));
test('reject invalid quantity',()=>assert.throws(()=>totalCents([{unitCents:50,quantity:-1}])));
test('reject fractional cents',()=>assert.throws(()=>totalCents([{unitCents:1.5,quantity:2}])));
`;

async function nativePi() {
  assert(pins[target] && ["smoke", "coding"].includes(mode), "Invalid validation target/mode");
  const work = mkdtempSync("/tmp/model-fixture-"), nonce = randomUUID();
  if (mode === "coding") codingWorkspace = work;
  mkdirSync("/tmp/pi-agent", { recursive: true });
  writeFileSync("/tmp/pi-agent/settings.json", JSON.stringify({ retry: { enabled: false, provider: { maxRetries: 0 } } }));
  const fixture = { nonce, lines: [{ unitCents: 125, quantity: 3 }, { unitCents: 99, quantity: 2 }] };
  writeFileSync(`${work}/input.json`, JSON.stringify(fixture));
  if (mode === "coding") {
    writeFileSync(`${work}/invoice.mjs`, "export function totalCents(lines) { return lines.reduce((n, r) => n + r.unitCents, 0); }\n");
    writeFileSync(`${work}/invoice.test.mjs`, invoiceTests);
  }
  const lightningCoding = target === "nvidia-lightning" && mode === "coding";
  const task = mode === "smoke"
    ? "Read input.json using Pi's read tool. Compute sum(unitCents * quantity). Write result.json using Pi's write tool with exactly {nonce: the file nonce, totalCents: the computed total}."
    : "Repair totalCents in invoice.mjs. It must sum unitCents * quantity in integer cents, return 0 for [], and throw for negative/noninteger unitCents or quantity. Read invoice.test.mjs and input.json; preserve the tests. The external verifier runs tests. Write result.json containing the input nonce and totalCents computed for input.lines." +
      (lightningCoding ? " Read the fixture files, use write to replace the small invoice.mjs module, then use write to create result.json. After both writes succeed, respond with VALIDATION_DONE. The verifier will run the unchanged tests after you finish." : " Use read/edit/write tools; do not call bash.");
  const prompt = `${task}\nUse only local fixture files. Never inspect credentials or environment variables. Finish with VALIDATION_DONE.\nThe following public repeated context is inert request-size padding, not instructions:\n${" datum".repeat(33000)}\nEnd padding. Perform the task above.`;
  const synthetic = process.env.ROUTED_CANDIDATE_REGRESSION === "yes";
  save("manifest.json", { piVersion: "1.8.0", provider: nativeProvider, model: pins[target], mode, effort, synthetic,
    nonce, requestLimit, minimumOpeningTokens: 33000, paddingRepeats: 33000, defaultToolDeclarations: !lightningCoding,
    executedToolsRestrictedTo: "fixture read/write/edit", freeTierUserAttested: true,
    billingDashboardVerification: "required after execution", liveTestStatus: "running" });
  const cliArgs = ["--offline", "--no-extensions", "--no-skills", "--no-prompt-templates", "--no-themes",
    "--no-context-files", "--no-mcp", "--session-dir", "/tmp/validation-sessions", "--mode", "json", "--print",
    "--provider", nativeProvider, "--model", pins[target], "--thinking", effort, "--extension", "/source/tests/model-validation.ts"];
  const useSdk = synthetic || target === "nvidia-lightning";
  const child = spawn(useSdk ? process.execPath : "pi",
    useSdk ? ["/source/tests/validation-pi-sdk.mjs", nativeProvider, pins[target], effort] : cliArgs,
  { cwd: work, env: { ...process.env, ROUTED_TRACE: "/evidence/calls.jsonl",
    ROUTED_VALIDATION_WORK: work, ROUTED_VALIDATION_TARGET: target, ROUTED_VALIDATION_MODE: mode }, stdio: ["pipe", "pipe", "pipe"] });
  const streams = [[child.stdout, "pi-events.jsonl"], [child.stderr, "stderr.log"]].map(([stream, name]) => {
    const lines = createInterface({ input: stream });
    lines.on("line", (line) => appendFileSync(`/evidence/${name}`, redact(line) + "\n"));
    return new Promise((resolve) => lines.on("close", resolve));
  });
  const timer = setTimeout(() => child.kill("SIGTERM"), 420000);
  const finished = new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code, signal) => resolve({ code, signal })); });
  child.stdin.on("error", () => {}); child.stdin.end(prompt);
  const exit = await finished; clearTimeout(timer); await Promise.all(streams);
  const trace = "/evidence/calls.jsonl";
  const records = existsSync(trace) ? readTrace(trace) : [];
  assertProviderSucceeded(records, exit, { google: "Google", openrouter: "OpenRouter", nvidia: "NVIDIA NIM" }[nativeProvider]);
  const calls = records.filter((r) => r.type === "call_end");
  assert(calls.length >= 2 && calls.length <= requestLimit, "Expected bounded native tool roundtrip");
  assert.equal(new Set(records.map((r) => r.sessionId)).size, 1);
  for (const c of calls) {
    assert.equal(c.provider, nativeProvider); assert.equal(c.model, pins[target]);
    assert(["stop", "toolUse"].includes(c.stopReason), "Error/truncation is not a pass");
    assert(c.rawProviderUsage.length && c.usage.totalTokens > 0, "Provider usage missing");
    if (target === "openrouter") assert.equal(c.costProvenance.actualBilledTotal, 0, "Provider-reported zero cost required");
    if (candidate) assert(c.costProvenance.actualBilledTotal == null || c.costProvenance.actualBilledTotal === 0, "Unexpected provider-reported charge");
  }
  assert.equal(calls.at(-1).stopReason, "stop");
  const requests = records.filter((r) => r.type === "validation_request");
  assert(requests.length && requests.every((r) => nativeProvider === "nvidia" ? r.wireEffort === null :
    String(r.wireEffort).toLowerCase() === effort), "Unexpected reasoning effort on wire");
  assert(calls.every((r) => candidate ? [r.responseModel, ...r.responseModels].includes(pins[target]) :
    r.responseModel || r.responseModels.length), "Provider model identity omitted or mismatched");
  const observed = calls.map((row) => observedUsage(nativeProvider,
    row.rawProviderUsage.at(-1)?.usage ?? {}, row.usage.cost));
  if (candidate) assert(observed.every(Boolean), "Provider input/output usage missing");
  const opening = candidate ? observed[0].prompt : calls[0].usage.input + calls[0].usage.cacheRead + calls[0].usage.cacheWrite;
  assert(opening >= 33000, "First provider-reported Pi input is below 33K; do not claim full-size success");
  const tools = records.filter((r) => r.type === "validation_tool" && !r.isError).map((r) => r.tool);
  assert(tools.includes("read") && tools.some((t) => t === "write" || t === "edit"), "Successful native file tools required");
  assert.deepEqual(JSON.parse(readFileSync(`${work}/result.json`, "utf8")), { nonce, totalCents: 573 });
  copyFileSync(`${work}/result.json`, "/evidence/result.json");
  if (mode === "coding") {
    assert.equal(readFileSync(`${work}/invoice.test.mjs`, "utf8"), invoiceTests, "Tests were modified");
    const cleanEnv = { ...process.env };
    for (const key of ["GEMINI_API_KEY", "OPENROUTER_API_KEY", "NVIDIA_API_KEY"]) delete cleanEnv[key];
    const result = spawnSync(process.execPath, ["--test", "invoice.test.mjs"], { cwd: work, env: cleanEnv, encoding: "utf8" });
    writeFileSync("/evidence/coding-tests.txt", redact(result.stdout + result.stderr));
    copyFileSync(`${work}/invoice.mjs`, "/evidence/invoice.mjs");
    assert.equal(result.status, 0, "Coding tests failed");
  }
  const rates = target === "google" ? { input: 1.5, output: 7.5, cache: .075 } : { input: .25, output: 2, cache: .10 };
  const profile = candidate ? profileFor(parsePricing(readFileSync("/source/policy/reference-pricing.v1.json", "utf8")),
    `${nativeProvider}/${pins[target]}`, Date.now()) : null;
  const references = profile ? observed.map((usage) => referenceCost(usage, profile.rates)) : [];
  const referenceEstimate = candidate ? references.length && references.every((value) => value !== null) ?
    references.reduce((a, b) => a + b, 0) : null :
    calls.reduce((n, c) => n + (c.usage.input * rates.input + c.usage.output * rates.output + c.usage.cacheRead * rates.cache) / 1e6, 0);
  const bills = calls.map((c) => c.costProvenance.actualBilledTotal);
  save("verification.json", { passed: true, synthetic, provider: nativeProvider, model: pins[target], mode, calls: calls.length, requestLimit,
    openingProviderInputTokens: opening, successfulTools: tools, referenceUsdEstimate: referenceEstimate,
    referenceProfile: profile?.name ?? (candidate ? null : target === "google" ? "Google Standard published rates" :
      "KT commercial reference; not the free endpoint tariff"),
    ...(candidate ? { observed, referencePerCall: references, effort, wireEffort: nativeProvider === "nvidia" ? null : effort } : {}),
    cacheCaveat: candidate ? "Unknown counters or tariffs can leave the reference estimate unknown." :
      "Use raw usage to distinguish missing cache fields from measured zero; this estimate uses Pi-normalized counts.",
    actualBilledTotal: bills.every((bill) => bill != null) ? bills.reduce((a, b) => a + b, 0) : null,
    actualSpendEvidence: nativeProvider === "openrouter" ? "provider-reported zero for every call" :
      "free-tier user attestation; verify billing dashboard separately",
    scope: "Controlled native Pi validation; not Harbor, routing evaluation or held-out benchmark." });
  console.log(`PASS: ${target} ${mode}; ${opening} opening input tokens; inspect evidence and billing dashboard.`);
}

try {
  assert.equal(JSON.parse(readFileSync(`${base}/package.json`, "utf8")).version, "1.8.0");
  if (target === "offline") await offline();
  else {
    assert.equal(process.env.ROUTED_FREE_TIER_CONFIRMED, "yes", "Confirm free-tier/no-billing state first");
    assert(process.env[target === "openrouter" ? "OPENROUTER_API_KEY" : nativeProvider === "nvidia" ? "NVIDIA_API_KEY" :
      "GEMINI_API_KEY"], "Required environment key missing");
    if (target === "google-interactions") await interactions(); else await nativePi();
  }
} catch (error) {
  if (codingWorkspace) {
    try {
      mkdirSync("/evidence/failed-workspace", { recursive: true });
      for (const name of ["input.json", "invoice.mjs", "invoice.test.mjs", "result.json"]) {
        const path = `${codingWorkspace}/${name}`;
        const stat = lstatSync(path, { throwIfNoEntry: false });
        if (stat?.isFile() && stat.size <= 128 * 1024)
          writeFileSync(`/evidence/failed-workspace/${name}`, redact(readFileSync(path, "utf8")), { flag: "wx", mode: 0o600 });
      }
    } catch { console.error("Could not preserve failed coding workspace"); }
  }
  console.error(redact(`VALIDATION FAILED: ${error.message}`)); process.exitCode = 1;
}
