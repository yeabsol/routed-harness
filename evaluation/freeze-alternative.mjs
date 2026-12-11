import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { flashLite, kimi, lightning } from "../extensions/routing/providers.ts";

const args = process.argv.slice(2);
const useLightning = args[0] === "--lightning";
if (useLightning) args.shift();
const [output, nimSmoke, nimCoding, googleSmoke, googleCoding] = args;
const nvidiaModel = useLightning ? lightning : kimi;
assert(output && nimSmoke && nimCoding && googleSmoke && googleCoding, "Expected destination and four live evidence directories");
assert.equal(process.env.ROUTED_ALTERNATIVE_BILLING_CONFIRMED, "yes", "Confirm both free routes and post-run account expenditure");
const rpm = Number(process.env.ROUTED_NVIDIA_RPM), rpd = Number(process.env.ROUTED_NVIDIA_RPD);
const quotaMode = process.env.ROUTED_NVIDIA_QUOTA_MODE ?? "provider-confirmed";
assert(quotaMode === "provider-confirmed" || (useLightning && quotaMode === "local-ceilings"), "Invalid NVIDIA quota provenance");
assert(Number.isSafeInteger(rpm) && rpm > 0 && rpm <= 40 && Number.isSafeInteger(rpd) && rpd > 0,
  "Enter valid NVIDIA dispatch ceilings");
const verdicts = [];
for (const [directory, provider, model, mode] of [
  [nimSmoke, "nvidia", nvidiaModel, "smoke"], [nimCoding, "nvidia", nvidiaModel, "coding"],
  [googleSmoke, "google", flashLite, "smoke"], [googleCoding, "google", flashLite, "coding"],
]) {
  const path = resolve(directory, "verification.json");
  assert(existsSync(path), `Missing live ${provider} ${mode} verdict in ${directory}`);
  const verdict = JSON.parse(readFileSync(path, "utf8"));
  assert(verdict.passed === true && verdict.synthetic === false && verdict.provider === provider &&
    verdict.model === model && verdict.mode === mode && verdict.openingProviderInputTokens >= 33000 &&
    verdict.successfulTools.includes("read") && verdict.successfulTools.some((tool) => ["edit", "write"].includes(tool)) &&
    (verdict.actualBilledTotal === null || verdict.actualBilledTotal === 0), "A required live validation verdict is missing");
  if (useLightning) assert(verdict.effort === (provider === "nvidia" ? "low" : "high") &&
    verdict.wireEffort === (provider === "nvidia" ? null : "high"), "Live validation effort differs from evaluation");
  verdicts.push({ provider, model, mode, opening: verdict.openingProviderInputTokens,
    billedUsd: verdict.actualBilledTotal, evidenceDirectory: resolve(directory).split(/[\\/]/).at(-1),
    verdictSha256: createHash("sha256").update(readFileSync(path, "utf8").replaceAll("\r\n", "\n")).digest("hex") });
}
const policyFilename = useLightning ? "routing.flash-lite-lightning.v1.json" : "routing.alternative.v1.json";
const policy = JSON.parse(readFileSync(new URL(`../policy/${policyFilename}`, import.meta.url), "utf8"));
for (const model of policy.models) model.availability = "validated";
const canonical = readFileSync(new URL("../HELDOUT.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const engine = process.env.ROUTED_ENGINE ?? "rules";
assert(["rules", "weighted"].includes(engine));
if (useLightning) assert.equal(engine, "rules", "The Flash-Lite/Lightning plan fixes Best to the rules engine");
const trialCallLimit = Number(process.env.ROUTED_TRIAL_CALL_LIMIT);
if (useLightning) assert(Number.isSafeInteger(trialCallLimit) && trialCallLimit >= 1 && trialCallLimit <= rpd && trialCallLimit <= 500,
  "Set one per-trial request ceiling within both confirmed daily limits");
const pricing = readFileSync(new URL("../policy/reference-pricing.v1.json", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const attestation = quotaMode === "local-ceilings" ? JSON.parse(readFileSync(new URL("./free-route-attestation.json", import.meta.url), "utf8")) : null;
if (attestation) assert.deepEqual({ nvidiaRpm: rpm, nvidiaRpd: rpd, trialRequests: trialCallLimit },
  attestation.localEvaluationCeilings, "Local ceilings must match the operator attestation");
const contents = JSON.stringify({ version: 1, pair: useLightning ? "flash-lite-lightning" : "alternative", policy, engine,
  billingConfirmed: true, nvidia: { rpm, rpd }, verdicts,
  ...(attestation ? { nvidiaQuotaMode: quotaMode, operatorAttestation: attestation } : {}),
  pricingSha256: createHash("sha256").update(pricing).digest("hex"),
  ...(useLightning ? { trialCallLimit } : {}),
  heldoutSha256: createHash("sha256").update(canonical).digest("hex") }, null, 2) + "\n";
if (existsSync(output)) assert.equal(readFileSync(output, "utf8").replaceAll("\r\n", "\n"), contents, "Existing freeze differs; preserve it");
else writeFileSync(output, contents, { flag: "wx", mode: 0o600 });
console.log("Frozen alternative configuration created. No evaluation tasks were started.");
