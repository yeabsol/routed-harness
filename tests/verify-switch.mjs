import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const [tracePath, nonce] = process.argv.slice(2);
assert(tracePath && nonce, "Usage: node verify-switch.mjs TRACE NONCE");
const records = readFileSync(tracePath, "utf8").trim().split(/\r?\n/).map(JSON.parse);
assert.equal(new Set(records.map((r) => r.sessionId)).size, 1, "Calls must share one session");
assert(records[0].sessionId, "Missing session ID");
assert.equal(records.filter((r) => r.type === "foundation_loaded").length, 1, "Extension must load once");
assert.equal(records.filter((r) => r.type === "call_start").length, 2, "Expected two calls");
const calls = records.filter((r) => r.type === "call_end");
assert.equal(calls.length, 2, "Expected two completed responses");
for (const [i, [provider, model, marker]] of [
  ["groq", "openai/gpt-oss-20b", "FOUNDATION_FIRST"],
  ["openrouter", "nvidia/nemotron-3-ultra-550b-a55b:free", "FOUNDATION_SECOND"],
].entries()) {
  const call = calls[i];
  assert.equal(call.call, i + 1);
  assert.equal(call.provider, provider);
  assert.equal(call.model, model);
  assert.equal(call.stopReason, "stop", "Errors or truncation cannot pass");
  assert.equal(call.text.trim(), `${marker} ${nonce}`, "Response must demonstrate session continuity");
  assert.equal(typeof call.thinkingLevel, "string", "Pi effort must be recorded");
  assert.equal(call.selectedEffort, i === 0 ? "low" : "medium");
  assert.equal(call.thinkingLevel, call.selectedEffort, "Response effort must match selected effort");
  assert(call.rawProviderUsage.some((r) => typeof r.usage.prompt_tokens === "number"
    && typeof r.usage.completion_tokens === "number"), "Missing raw provider usage");
  for (const field of ["input", "output", "cacheRead", "cacheWrite", "totalTokens"]) {
    assert(Number.isFinite(call.usage[field]) && call.usage[field] >= 0, `Missing/invalid usage: ${field}`);
  }
  assert(call.usage.totalTokens > 0, "No observed token usage");
  for (const field of ["input", "output", "cacheRead", "cacheWrite", "total"]) {
    assert(Number.isFinite(call.usage.cost[field]), `Missing cost field: ${field}`);
  }
  assert.equal(call.costProvenance.actualBilledTotal,
    call.usage.cost.totalFromProvider === true ? call.usage.cost.total : null);
}
const switches = records.filter((r) => r.type === "switch_applied");
assert.equal(switches.length, 1);
assert.equal(switches[0].afterCall, 1);
assert.equal(records.filter((r) => r.type === "switch_failed").length, 0);
const switchIndex = records.indexOf(switches[0]);
assert(records.indexOf(calls[0]) < switchIndex);
assert(switchIndex < records.findIndex((r) => r.type === "call_start" && r.call === 2));
console.log("PASS: two real responses, Groq -> OpenRouter, one session, continuity and usage captured.");
console.log("This checks switching only; it does not establish cache hits, savings or 3x pricing compliance.");
