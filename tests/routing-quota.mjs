import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { isRateLimitError, quotaError, QuotaLedger, retryDelay } from "../extensions/routing/quota.ts";
import { TrialBudget } from "../extensions/routing/trial.ts";

const directory = mkdtempSync("/tmp/routed-quota-");
const model = "gemini-3.1-flash-lite";
const ledger = new QuotaLedger(directory);
const native = new TrialBudget(Infinity, { minute: 40, day: 100 }, ledger);
const now = Date.now();
const reservation = native.reserve("google", 120_000, now, model);
assert("id" in reservation);
assert.equal(reservation.input, 145_024);

const modulePath = new URL("../extensions/routing/quota.ts", import.meta.url).href;
function nextHarborProcess(input, at = now, provider = "google") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { QuotaLedger } from ${JSON.stringify(modulePath)};
    const response = new QuotaLedger(${JSON.stringify(directory)}).reserve(${JSON.stringify(provider)},
      ${input}, { minute: 15, day: 500, input: 200_000 }, ${at});
    console.log(JSON.stringify(response));`], { encoding: "utf8" }));
}
assert.deepEqual(nextHarborProcess(60_000), { reason: "local-minute-ceiling", waitMs: 60_000 });
assert("id" in nextHarborProcess(0, now, "nvidia"));
native.record({ sessionId: "child", requestId: 1, provider: "google", model, observed: { prompt: 100_000 },
  billedUsd: null, referenceUsd: null }, reservation);
assert("id" in nextHarborProcess(60_000));
assert.equal(native.summary().calls, 1);
assert.equal(native.summary("child").prompt.total, 100_000);
native.beginTask();
assert.equal(native.summary().calls, 0);
assert.equal(nextHarborProcess(50_000).reason, "local-minute-ceiling");
assert("id" in nextHarborProcess(50_000, now + 60_000));

assert.equal(retryDelay({ "Retry-After": "44" }, now), 44_000);
assert.deepEqual(quotaError("GenerateContentInputTokensPerModelPerMinute-FreeTier. Please retry in 44.296903182s.", 44_000),
  { kind: "minute", delay: 44_297 });
assert.deepEqual(quotaError('GenerateContentRequestsPerDayPerProject. "retryDelay": "3s"', null),
  { kind: "daily", delay: 3000 });
assert.deepEqual(quotaError("RESOURCE_EXHAUSTED", null), { kind: "unknown", delay: null });
const throttle = new QuotaLedger();
const limits = { minute: 15, day: 500, input: 200_000 };
const flashLimits = new TrialBudget();
for (let i = 0; i < 500; i++) {
  const at = now + Math.floor(i / 15) * 60_000;
  assert("id" in flashLimits.reserve("google", 1, at, model));
  if (i === 14) assert.equal(flashLimits.reserve("google", 1, at, model).reason, "local-minute-ceiling");
}
assert.equal(flashLimits.reserve("google", 1, now + 34 * 60_000, model).reason, "local-daily-ceiling");
throttle.throttle("google", "minute", 44_297, now);
assert.deepEqual(throttle.reserve("google", 1, limits, now + 1000), { reason: "provider-minute-quota", waitMs: 43_297 });
throttle.throttle("google", "daily", null, now);
assert.equal(throttle.reserve("google", 1, limits, now + 60_000).reason, "provider-daily-quota");
assert("id" in throttle.reserve("google", 1, limits, now + 86_400_000));

const reset = Date.parse("2026-12-12T08:00:00Z");
const accounts = new QuotaLedger();
const nvidiaLocal = { minute: 1, day: 1, input: Infinity };
const googleWindow = { minute: 3, day: 1, input: 200_000, dailyResetUtcHour: 8 };
assert("id" in accounts.reserve("google", 10, googleWindow, reset - 1000));
assert.equal(accounts.reserve("google", 10, googleWindow, reset - 1).reason, "local-daily-ceiling");
assert("id" in accounts.reserve("google", 10, googleWindow, reset));
assert("id" in accounts.reserve("nvidia", 0, nvidiaLocal, reset - 1000));
assert.equal(accounts.reserve("nvidia", 0, nvidiaLocal, reset).reason, "local-daily-ceiling");
accounts.throttle("nvidia", "daily", null, reset);
assert.equal(accounts.reserve("nvidia", 0, nvidiaLocal, reset + 1).reason, "provider-daily-quota");
const googleThrottle = new QuotaLedger();
googleThrottle.throttle("google", "daily", 1000, reset - 50_000, 8);
assert.equal(googleThrottle.reserve("google", 10, googleWindow, reset - 1).reason, "provider-daily-quota");
assert("id" in googleThrottle.reserve("google", 10, googleWindow, reset));

assert(isRateLimitError('{"error":{"code":429}}'));
assert(isRateLimitError("429 Too Many Requests"));
assert(!isRateLimitError("A tool log mentioning HTTP 429"));
assert(!isRateLimitError('{"error":{"code":400,"message":"429"}}'));
const ceiling = new TrialBudget(60);
for (let i = 0; i < 60; i++)
  assert("id" in ceiling.reserve("google", 1, now + Math.floor(i / 15) * 60_000, model));
assert.equal(ceiling.reserve("google", 1, now + 300_000, model).reason, "trial-request-cap");
assert.equal(new TrialBudget().reserve("unsupported", 1, now, model).reason, "quota-provider-unsupported");
assert.equal(new TrialBudget().reserve("google", 250_000, now, model).reason, "local-input-ceiling");
const brief = new QuotaLedger();
brief.throttle("google", "minute", 1000, Date.now() - 975);
const waiting = new TrialBudget(Infinity, undefined, brief, true);
let notices = 0;
assert("id" in await waiting.acquire("google", 100, model, () => notices++, () => true));
assert.equal(notices, 1);
brief.throttle("google", "minute", 61_000, Date.now());
assert.equal((await waiting.acquire("google", 100, model, () => assert.fail(), () => true)).reason, "provider-minute-quota");
console.log("PASS Shared quota across child/parent and separate processes, reconciliation, day/minute cooldowns and bounded pacing");
