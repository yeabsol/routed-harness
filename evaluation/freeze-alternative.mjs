import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { flashLite, kimi } from "../extensions/routing/providers.ts";

const [output, nimSmoke, nimCoding, googleSmoke, googleCoding] = process.argv.slice(2);
assert(output && nimSmoke && nimCoding && googleSmoke && googleCoding, "Expected destination and four live evidence directories");
assert.equal(process.env.ROUTED_ALTERNATIVE_BILLING_CONFIRMED, "yes", "Confirm both free routes and post-run account expenditure");
const rpm = Number(process.env.ROUTED_NVIDIA_RPM), rpd = Number(process.env.ROUTED_NVIDIA_RPD);
assert(Number.isSafeInteger(rpm) && rpm > 0 && rpm <= 40 && Number.isSafeInteger(rpd) && rpd > 0,
  "Enter the verified NVIDIA model RPM and daily quota");
const verdicts = [];
for (const [directory, provider, model, mode] of [
  [nimSmoke, "nvidia", kimi, "smoke"], [nimCoding, "nvidia", kimi, "coding"],
  [googleSmoke, "google", flashLite, "smoke"], [googleCoding, "google", flashLite, "coding"],
]) {
  const verdict = JSON.parse(readFileSync(resolve(directory, "verification.json"), "utf8"));
  assert(verdict.passed === true && verdict.synthetic === false && verdict.provider === provider &&
    verdict.model === model && verdict.mode === mode && verdict.openingProviderInputTokens >= 33000 &&
    verdict.successfulTools.includes("read") && verdict.successfulTools.some((tool) => ["edit", "write"].includes(tool)) &&
    (verdict.actualBilledTotal === null || verdict.actualBilledTotal === 0), "A required live validation verdict is missing");
  verdicts.push({ provider, model, mode, opening: verdict.openingProviderInputTokens,
    billedUsd: verdict.actualBilledTotal, evidenceDirectory: resolve(directory).split(/[\\/]/).at(-1) });
}
const policy = JSON.parse(readFileSync(new URL("../policy/routing.alternative.v1.json", import.meta.url), "utf8"));
for (const model of policy.models) model.availability = "validated";
const canonical = readFileSync(new URL("../HELDOUT.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const engine = process.env.ROUTED_ENGINE ?? "rules";
assert(["rules", "weighted"].includes(engine));
writeFileSync(output, JSON.stringify({ version: 1, pair: "alternative", policy, engine,
  billingConfirmed: true, nvidia: { rpm, rpd }, verdicts,
  heldoutSha256: createHash("sha256").update(canonical).digest("hex") }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
console.log("Frozen alternative configuration created. No evaluation tasks were started.");
