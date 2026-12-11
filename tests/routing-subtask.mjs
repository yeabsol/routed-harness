import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager }
  from "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js";
import { TrialBudget } from "../extensions/routing/trial.ts";

const local = new TrialBudget();
const small = 16;
for (let i = 0; i < 5; i++) assert("id" in local.reserve("google", small, 0, "hydrogen"));
assert.equal(local.reserve("google", small, 1, "hydrogen").reason, "provider-minute-quota");
for (let minute = 1; minute < 4; minute++)
  for (let i = 0; i < 5; i++) assert("id" in local.reserve("google", small, minute * 60_000, "hydrogen"));
assert.equal(local.reserve("google", small, 240_000, "hydrogen").reason, "provider-daily-quota");
assert("id" in local.reserve("google", small, 86_400_000, "hydrogen"));
assert.equal(new TrialBudget().reserve("google", 250_000, 0, "hydrogen").reason, "provider-input-too-large");
const free = new TrialBudget();
for (let i = 0; i < 50; i++) assert("id" in free.reserve("openrouter", small, Math.floor(i / 20) * 60_000, "free"));
assert.equal(free.reserve("openrouter", small, 180_000, "free").reason, "provider-daily-quota");
const boundedBudget = new TrialBudget(1);
assert("id" in boundedBudget.reserve("openrouter", small, 0, "free"));
assert.equal(boundedBudget.reserve("google", small, 0, "hydrogen").reason, "provider-quota");
boundedBudget.beginTask();
assert("id" in boundedBudget.reserve("google", small, 0, "hydrogen"));
console.log("PASS Shared rolling RPM, RPD and conservative input reservation limits");

process.env.PI_OFFLINE = "1";
const low = "nvidia/nemotron-3-ultra-550b-a55b:free";
const high = "gemini-4-hydrogen";
const nonce = "PARENT-ONLY-FIXTURE-7";
const spec = { goal: "CHILD-SPEC-7 inspect the approved fixture", facts: "Fixture source is authoritative.",
  constraints: "Read only", acceptance: "Report the visible result", artifacts: ["approved.txt"] };
const root = mkdtempSync("/tmp/subtask-acceptance-");
const calls = (list) => list.map(([name, args], i) => ({
  index: i, id: `fixture_call_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) },
}));

async function run(label, { sensitive = false, unavailable = false, positive = false, unauthorized = false,
  budget = false, trialLimit } = {}) {
  const cwd = `${root}/${label}`;
  mkdirSync(cwd);
  writeFileSync(`${cwd}/approved.txt`, "APPROVED-FILE-FIXTURE-7");
  writeFileSync(`${cwd}/private.txt`, "UNAPPROVED-FILE-7");
  const allowed = `${root}/${label}-allowlist.json`;
  writeFileSync(allowed, JSON.stringify(["approved.txt"]));
  Object.assign(process.env, {
    GEMINI_API_KEY: "offline-placeholder-not-a-key", OPENROUTER_API_KEY: "offline-placeholder-not-a-key",
    ROUTED_SCOPE_ROOT: cwd, ROUTED_SCOPE_CLASS: sensitive ? "sensitive" : "routine",
    ROUTED_FREE_MODELS: `openrouter/${low},google/${high}`,
    ROUTED_SUBTASK_ARTIFACTS_FILE: allowed,
  });
  delete process.env.ROUTED_COMMANDS_FILE;
  delete process.env.ROUTED_POLICY_FILE;
  if (trialLimit) process.env.ROUTED_TRIAL_CALL_LIMIT = String(trialLimit);
  else delete process.env.ROUTED_TRIAL_CALL_LIMIT;
  if (unavailable) process.env.ROUTED_SUBTASK_FREE_MODELS = `openrouter/${low}`;
  else delete process.env.ROUTED_SUBTASK_FREE_MODELS;
  const agentDir = `${root}/agent-${label}`;
  const settingsManager = SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
    cacheWarming: "off", compaction: { enabled: false } });
  const loader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true,
    noSkills: true, noContextFiles: true, noThemes: true, noPromptTemplates: true,
    disabledBuiltinExtensions: ["mcp"], additionalExtensionPaths: ["/source/extensions/routing/session.ts"] });
  await loader.reload();
  const { session } = await createAgentSession({ cwd, agentDir, resourceLoader: loader, settingsManager,
    sessionManager: SessionManager.inMemory(cwd) });
  const parentId = session.sessionManager.getSessionId();
  const errors = [];
  await session.bindExtensions({ mode: "print", onError: (error) => errors.push(error.error) });
  const original = globalThis.fetch;
  const seen = [];
  let childCount = 0, parentCount = 0;
  globalThis.fetch = async (url, init) => {
    const destination = url instanceof Request ? url.url : String(url);
    const wire = JSON.parse(init?.body ?? await url.clone().text());
    const serialized = JSON.stringify(wire);
    const child = !serialized.includes(nonce);
    const google = destination.startsWith("https://generativelanguage.googleapis.com/");
    const index = child ? ++childCount : ++parentCount;
    seen.push({ child, google, serialized });
    assert.equal(google, sensitive);
    if (child) {
      assert(serialized.includes("CHILD-SPEC-7"));
      assert(!serialized.includes("UNAPPROVED-FILE-7"));
      const declared = google ? wire.tools.flatMap((entry) => entry.functionDeclarations.map((tool) => tool.name)) :
        wire.tools.map((tool) => tool.function.name);
      assert.deepEqual(declared, ["read"]);
      assert.equal(google ? wire.generationConfig.maxOutputTokens : wire.max_tokens, 1024);
    }
    let toolCalls = [], text = "";
    if (!child && index === 1) {
      toolCalls = calls([["route_subtask", { ...spec, artifacts: unauthorized ? ["private.txt"] : spec.artifacts }]]);
    } else if (!child && index === 2) {
      if (!unauthorized) {
        assert(serialized.includes(unavailable ? "no-compliant-model" : budget ? "subtask-call-limit" : "CHILD-FINDING-7"));
        // Attempt a second delegation. It must never produce another child.
        toolCalls = calls([["route_subtask", spec]]);
      } else text = "Parent handled artifact refusal";
    } else if (!child) text = "Parent assessed child result";
    else if (index === 1 || budget) {
      toolCalls = calls([["read", { path: "approved.txt" }], ["read", { path: "private.txt" }],
        ["write", { path: "mutated.txt", content: "no" }], ["route_subtask", spec]]);
    } else {
      assert(serialized.includes("APPROVED-FILE-FIXTURE-7"));
      text = "CHILD-FINDING-7";
    }
    if (google) {
      const response = { modelVersion: high, candidates: [{ finishReason: "STOP", content: { role: "model",
        parts: toolCalls.length ? toolCalls.map((tool) => ({ functionCall: { name: tool.function.name,
          args: JSON.parse(tool.function.arguments) } })) : [{ text }],
      } }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 4, totalTokenCount: 124 } };
      return new Response(`data: ${JSON.stringify(response)}\n\n`, { headers: { "content-type": "text/event-stream" } });
    }
    assert(destination.startsWith("https://openrouter.ai/api/v1/"));
    assert.deepEqual(wire.provider.max_price, { prompt: 0, completion: 0, request: 0 });
    const response = { id: "offline", model: low, choices: [{ index: 0,
      delta: toolCalls.length ? { tool_calls: toolCalls } : { content: text },
      finish_reason: toolCalls.length ? "tool_calls" : "stop",
    }], usage: { prompt_tokens: 120, completion_tokens: 4, total_tokens: 124, is_byok: false,
      prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, cost: positive && child ? 0.01 : 0 } };
    return new Response(`data: ${JSON.stringify(response)}\n\ndata: [DONE]\n\n`, {
      headers: { "content-type": "text/event-stream" },
    });
  };
  try {
    await session.prompt(`Parent authorized the fixture. Keep ${nonce} in parent history. Delegate through the subtask tool.`);
    await session.waitForIdle();
    const evidence = session.sessionManager.getEntries().filter((entry) => entry.customType === "routing-economics")
      .map((entry) => entry.data);
    const start = evidence.find((entry) => entry.type === "subtask_start");
    const end = evidence.find((entry) => entry.type === "subtask_end");
    const aggregate = evidence.findLast((entry) => entry.type === "trial_usage");
    assert(!existsSync(`${cwd}/mutated.txt`));
    return { errors, seen, parentId, childCount, parentCount, start, end, aggregate, evidence };
  } finally {
    globalThis.fetch = original;
    session.dispose();
  }
}

const result = await run("routine");
assert.equal(result.childCount, 2, JSON.stringify(result));
assert.equal(result.parentCount, 3);
assert.notEqual(result.start.sessionId, result.parentId);
assert.equal(result.start.sessionId, result.end.childSessionId);
assert.equal(result.start.parentSessionId, result.parentId);
assert.deepEqual(result.start.artifacts, ["approved.txt"]);
assert.equal(result.start.floor, 1);
assert.equal(result.end.status, "completed");
assert.equal(result.end.records.length, 2);
assert.equal(result.end.decisions.find((entry) => entry.type === "comparison").proposal.model, `openrouter/${low}`);
assert.equal(result.end.decisions.find((entry) => entry.type === "request").cache, "no-observation");
assert.equal(result.end.usage.billedUsd.total, 0);
assert.equal(result.aggregate.usage.calls, 5);
assert.equal(result.aggregate.usage.prompt.total, 600);
assert.equal(result.aggregate.usage.output.total, 20);
assert.equal(result.evidence.filter((entry) => entry.type === "subtask_start").length, 1);

const sensitive = await run("sensitive", { sensitive: true });
assert.equal(sensitive.childCount, 2, JSON.stringify(sensitive));
assert.equal(sensitive.start.floor, 2);
assert.equal(sensitive.end.decisions.find((entry) => entry.type === "comparison").proposal.model, `google/${high}`);
assert(sensitive.seen.every((entry) => entry.google));
assert.equal(sensitive.aggregate.usage.billedUsd.total, null);
assert.equal(sensitive.aggregate.usage.billedUsd.missing, 5);

const missing = await run("unavailable", { sensitive: true, unavailable: true });
assert.equal(missing.childCount, 0, JSON.stringify(missing));
assert.equal(missing.end.status, "blocked");
assert.match(missing.end.diagnostic, /no-compliant-model/);
assert.equal(missing.end.usage.calls, 0);

const denied = await run("artifact-refused", { unauthorized: true });
assert.equal(denied.childCount, 0);
assert.equal(denied.start, undefined);
assert.equal(denied.end.status, "refused");

const spend = await run("spend", { positive: true });
assert.equal(spend.childCount, 1);
assert.equal(spend.parentCount, 1);
assert.equal(spend.aggregate.usage.billedUsd.total, 0.01);

const bounded = await run("bounded", { budget: true });
assert.equal(bounded.childCount, 3);
assert.equal(bounded.end.status, "blocked");
assert.match(bounded.end.diagnostic, /subtask-call-limit/);
const sharedLimit = await run("shared-call-limit", { trialLimit: 2 });
assert.equal(sharedLimit.parentCount, 1);
assert.equal(sharedLimit.childCount, 1);
assert.match(sharedLimit.end.diagnostic, /provider-quota/);
assert.equal(sharedLimit.aggregate.usage.calls, 2);
console.log("PASS Native fresh sessions, inherited floor, scoped artifacts, tool handoff, zero-attempt denial, shared spend and bounded delegation");
