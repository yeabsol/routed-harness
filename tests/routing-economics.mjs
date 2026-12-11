import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { observedUsage, parsePricing, preferStaying, profileFor, referenceCost } from "../extensions/routing/economics.ts";
import { RoutingContext } from "../extensions/routing/context.ts";

const pricing = parsePricing(readFileSync(new URL("../policy/reference-pricing.v1.json", import.meta.url), "utf8"));
const date = Date.parse("2026-12-11T14:00:00Z");
const hydrogen = { model: pricing[0].model, effort: "medium" };
const nemotron = { model: pricing[1].model, effort: "medium" };
const closeTo = (value, expected) => assert(Math.abs(value - expected) < 1e-10, `${value} != ${expected}`);
const warm = { prompt: 36_000, read: 33_000, write: null, output: 200 };
const cold = { ...warm, read: 0, write: 0 };
closeTo(referenceCost(warm, pricing[0].rates), 0.008475);
closeTo(referenceCost(cold, pricing[1].rates), 0.0094);
closeTo(referenceCost(cold, pricing[1].rates) - referenceCost(warm, pricing[0].rates), 0.000925);
closeTo(referenceCost({ prompt: 1_000, read: 400, write: 250, output: 100 },
  { input: 2, read: 0.2, write: 2.5, output: 8 }), 0.002205);
assert.equal(referenceCost({ ...cold, write: 1 }, pricing[1].rates), null);
assert.equal(referenceCost({ ...cold, read: null }, pricing[1].rates), null);
assert.equal(referenceCost({ ...cold, read: 1, write: cold.prompt }, pricing[0].rates), null);
assert.equal(referenceCost({ ...cold, write: null }, pricing[1].rates), null);
assert.equal(profileFor(pricing, hydrogen.model, Date.parse("2027-01-12T00:00:00Z")), undefined);

const fixture = new RoutingContext();
const history = [{ role: "user", content: "a".repeat(20_000) }];
const tools = ["read", "write"];
const context = fixture.snapshot(history, tools);
const native = { config: { systemInstruction: "persistent" },
  contents: history.map(({ content }) => ({ role: "user", parts: [{ text: content }] })) };
const first = fixture.wire(native, "google-generative-ai", context);
fixture.record(hydrogen, { at: date, ...first, usage: { ...warm, billedUsd: null } });
const next = fixture.snapshot([...history, { role: "user", content: "follow-up" }], tools);
const stay = fixture.estimate(pricing, hydrogen, next, date + 1000, hydrogen);
assert.equal(stay.cache, "possible-warm");
assert.equal(stay.warmRead, 33_000);
assert(stay.warm < stay.cold);
assert.equal(fixture.warmOnWire(hydrogen, first.wire, stay), true);
const changed = fixture.wire({ ...native, config: { ...native.config, tools: [{ different: true }] } },
  "google-generative-ai", context);
assert.equal(fixture.warmOnWire(hydrogen, changed.wire, stay), false);
assert.equal(fixture.estimate(pricing, hydrogen, fixture.snapshot(history, ["edit"]), date + 1000, hydrogen).cache, "prefix-changed");
assert.equal(fixture.estimate(pricing, hydrogen, next, date + 300_000, hydrogen).cache, "expired");
assert.equal(fixture.estimate(pricing, nemotron, next, date + 1000, hydrogen).cache, "model-changed");
const change = fixture.estimate(pricing, { ...hydrogen, effort: "high" }, next, date + 1000, hydrogen);
assert.equal(change.cache, "effort-or-route-changed");
assert.equal(change.warm, null);
const costly = { ...change, cold: stay.referenceUsd + 0.01 };
assert(preferStaying(stay, costly, true, false));
assert(!preferStaying(stay, { ...costly, cold: stay.referenceUsd }, true, false));
assert(!preferStaying(stay, costly, false, false));
assert(!preferStaying(stay, costly, true, true));
assert(!preferStaying(stay, { ...costly, writeScenario: "unknown-tariff" }, true, false));
for (const [read, expected] of [[null, "unknown"], [0, "reported-miss"]]) {
  fixture.record(hydrogen, { at: date, ...first, usage: { ...warm, read, billedUsd: null } });
  assert.equal(fixture.estimate(pricing, hydrogen, next, date + 1000, hydrogen).cache, expected);
}
fixture.compact();
assert.equal(fixture.generation, 1);
assert.equal(fixture.estimate(pricing, hydrogen, next, date + 1000, hydrogen).warm, null);
console.log("PASS Reference bucket arithmetic, surcharges, missing counters, price date, prefix changes, TTL, cold effort/model changes and discretionary precedence");

assert.deepEqual(observedUsage("google", { promptTokenCount: 100, candidatesTokenCount: 15, thoughtsTokenCount: 5 },
  { total: 0 }), { prompt: 100, read: null, write: null, output: 20, billedUsd: null });
assert.deepEqual(observedUsage("openrouter", { prompt_tokens: 100, completion_tokens: 20,
  completion_tokens_details: { reasoning_tokens: 5 }, prompt_tokens_details: { cached_tokens: 0 } },
  { total: 0, totalFromProvider: true }), { prompt: 100, read: 0, write: null, output: 20, billedUsd: 0 });

let replayed = 0;
for (const [id, provider, opening, cached] of [
  ["r3XZXnhf", "google", 34419, [null, 32370, 32485]],
  ["JsF55Uy3", "google", 34463, [null, 32414, 32966, 33620]],
  ["5sLbQDf7", "openrouter", 34738, [0, 30688, 35072]],
  ["xxwxVxFh", "openrouter", 34783, [0, 30688, 35072, 35072]],
]) {
  const path = new URL(`../runs/model-validation-${id}/calls.jsonl`, import.meta.url);
  if (!existsSync(path)) continue;
  const trace = readFileSync(path, "utf8");
  const observed = trace.trim().split(/\r?\n/).map(JSON.parse).filter((row) => row.type === "call_end").map((row) => {
    const usage = observedUsage(provider, row.rawProviderUsage.at(-1).usage, row.usage.cost);
    assert.equal(usage.output, row.usage.output);
    assert.equal(usage.billedUsd, provider === "google" ? null : 0);
    const price = referenceCost(usage, pricing[provider === "google" ? 0 : 1].rates);
    if (usage.read === null) assert.equal(price, null);
    else assert(price > 0);
    return usage;
  });
  assert.equal(observed[0].prompt, opening);
  assert.deepEqual(observed.map((item) => item.read), cached);
  replayed++;
}
if (process.env.ROUTED_REQUIRE_VALIDATION_EVIDENCE === "yes") assert.equal(replayed, 4);
console.log(`PASS Usage fixtures and ${replayed}/4 available live traces reconcile prompt, cache, output and billed-cost evidence`);
