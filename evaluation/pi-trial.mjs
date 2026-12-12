import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants, accessSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { flashLite, kimi, lightning } from "../extensions/routing/providers.ts";

const [mode, instructionPath, sessionDir] = process.argv.slice(2);
if (!["A", "B", "Best"].includes(mode) || !instructionPath || !sessionDir) throw new Error("Expected mode, instruction and session directory");
if (process.env.ROUTED_EVAL_ARMED !== "yes" && process.env.ROUTED_EVAL_FIXTURE !== "yes")
  throw new Error("Evaluation launch is not authorized");
const pi = realpathSync(process.env.ROUTED_PI_PACKAGE ??
  "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent");
if (JSON.parse(readFileSync(resolve(pi, "package.json"), "utf8")).version !== "1.8.0")
  throw new Error("Expected Pi 1.8.0");
const sdk = await import(pathToFileURL(resolve(pi, "dist/index.js")));
const cwd = realpathSync(process.cwd());
const workspace = mkdtempSync(resolve(tmpdir(), "routed-evaluation-"));
const preset = { A: { model: `google/${flashLite}`, effort: "high" },
  B: { model: `nvidia/${lightning}`, effort: "low" } };
let session;
try {
  process.env.PI_OFFLINE = "1";
  process.env.ROUTED_SCOPE_ROOT = cwd;
  process.env.ROUTED_EVAL_FILE_TOOLS_ONLY = "yes";
  delete process.env.ROUTED_POLICY_FILE;
  let frozenPolicy;
  const fixture = process.env.ROUTED_EVAL_FIXTURE === "yes";
  const corrected = process.env.ROUTED_CORRECTED_BEST === "yes";
  if (corrected && (fixture || mode !== "Best" || process.env.ROUTED_COMMANDS_FILE))
    throw new Error("Corrected Best requires the classified file-tool protocol");
  const quotaDir = "/tmp/routed-eval-quota";
  const quotaMounted = readFileSync("/proc/self/mountinfo", "utf8").split("\n")
    .some((line) => line.split(" ")[4] === quotaDir);
  if (fixture) {
    if (quotaMounted) process.env.ROUTED_QUOTA_DIR = quotaDir;
    frozenPolicy = JSON.parse(readFileSync(new URL("../policy/routing.flash-lite-lightning.v1.json", import.meta.url), "utf8"));
    for (const model of frozenPolicy.models) model.availability = "validated"; // Offline fixture only.
    process.env.ROUTED_NVIDIA_RPM = "40";
    process.env.ROUTED_NVIDIA_RPD = "20";
  } else {
    if (process.env.ROUTED_QUOTA_DIR !== quotaDir || !quotaMounted) throw new Error("Expected the shared quota bind mount");
    accessSync(quotaDir, constants.W_OK | constants.X_OK);
    const freeze = JSON.parse(readFileSync(process.env.ROUTED_EVAL_FROZEN_FILE, "utf8"));
    const canonical = readFileSync(new URL("../HELDOUT.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
    if (freeze.version !== 1 || !["alternative", "flash-lite-lightning"].includes(freeze.pair) || freeze.billingConfirmed !== true ||
        freeze.heldoutSha256 !== createHash("sha256").update(canonical).digest("hex") ||
        freeze.verdicts?.length !== 4 || !["rules", "weighted"].includes(freeze.engine))
      throw new Error("Expected the validated frozen alternative pair");
    frozenPolicy = freeze.policy;
    if (process.env.ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED === "yes") {
      if (!corrected) throw new Error("Experimental file errors require corrected Best");
      const { version, fileErrors, ...rest } = JSON.parse(readFileSync(
        new URL("../policy/routing.flash-lite-lightning.experimental.v2.json", import.meta.url), "utf8"));
      assert.deepEqual({ ...rest, version: 1 }, freeze.policy);
      if (version !== 2 || !fileErrors) throw new Error("Missing experimental corrected policy");
      frozenPolicy = { ...rest, version, fileErrors };
    }
    const useLightning = freeze.pair === "flash-lite-lightning";
    if (corrected && (!useLightning || freeze.engine !== "rules" || freeze.trialCallLimit !== 60))
      throw new Error("Corrected Best requires the original pair, engine and 60-request cap");
    if (useLightning) {
      const pricing = readFileSync(new URL("../policy/reference-pricing.v1.json", import.meta.url), "utf8").replaceAll("\r\n", "\n");
      if (freeze.engine !== "rules" || freeze.pricingSha256 !== createHash("sha256").update(pricing).digest("hex") ||
          !Number.isSafeInteger(freeze.trialCallLimit) || freeze.trialCallLimit < 1)
        throw new Error("Frozen engine, reference pricing or per-trial request limit invalid");
      process.env.ROUTED_TRIAL_CALL_LIMIT = String(freeze.trialCallLimit);
    }
    const nvidiaModel = useLightning ? lightning : kimi;
    for (const [provider, id, tier] of [["nvidia", nvidiaModel, useLightning ? 1 : 2], ["google", flashLite, useLightning ? 2 : 1]]) {
      if (frozenPolicy.models.length !== 2 || !frozenPolicy.models.some((model) => model.provider === provider &&
          model.id === id && model.tier === tier && model.availability === "validated" && model.route === "free"))
        throw new Error("Unexpected frozen model pool");
      for (const mode of ["smoke", "coding"]) if (!freeze.verdicts.some((verdict) => verdict.provider === provider &&
          verdict.model === id && verdict.mode === mode && verdict.opening >= 33000 &&
          (verdict.billedUsd === null || verdict.billedUsd === 0))) throw new Error("Missing live frozen verdict");
    }
    process.env.ROUTED_ENGINE = freeze.engine;
    process.env.ROUTED_NVIDIA_RPM = String(freeze.nvidia.rpm);
    process.env.ROUTED_NVIDIA_RPD = String(freeze.nvidia.rpd);
    if (freeze.nvidiaQuotaMode === "local-ceilings") {
      const attestation = freeze.operatorAttestation;
      const declaredQuota = attestation?.nvidia?.providerModelQuota;
      if (!useLightning || attestation?.source !== "operator-attestation" || attestation.google?.dailyResetUtcHour !== 8 ||
          !declaredQuota || ["rpm", "rpd", "remaining", "reset", "inputTpm"].some((key) => declaredQuota[key] !== null))
        throw new Error("Invalid conditional quota attestation");
      process.env.ROUTED_NVIDIA_QUOTA_MODE = "local-ceilings";
      process.env.ROUTED_GOOGLE_RESET_UTC = "8";
    }
    preset[useLightning ? "B" : "A"] = { model: `nvidia/${nvidiaModel}`, effort: "low" };
    preset[useLightning ? "A" : "B"] = { model: `google/${flashLite}`, effort: "high" };
  }
  if (mode !== "Best") {
    const policy = frozenPolicy ?? JSON.parse(readFileSync(new URL("../policy/routing.v1.json", import.meta.url), "utf8"));
    const selected = policy.models.find((model) => `${model.provider}/${model.id}` === preset[mode].model);
    if (!selected?.efforts.includes(preset[mode].effort)) throw new Error("Pinned provider effort is unavailable");
    writeFileSync(resolve(workspace, "policy.json"), JSON.stringify({ ...policy,
      models: [{ ...selected, efforts: [preset[mode].effort] }] }), { mode: 0o600 });
    process.env.ROUTED_POLICY_FILE = resolve(workspace, "policy.json");
    delete process.env.ROUTED_SUBTASK_ARTIFACTS_FILE;
  } else if (frozenPolicy) {
    writeFileSync(resolve(workspace, "policy.json"), JSON.stringify(frozenPolicy), { mode: 0o600 });
    process.env.ROUTED_POLICY_FILE = resolve(workspace, "policy.json");
  }
  const agentDir = resolve(workspace, "agent");
  mkdirSync(agentDir);
  const settingsManager = sdk.SettingsManager.inMemory({ retry: { enabled: false }, provider: { maxRetries: 0 },
    cacheWarming: "off", compaction: { enabled: false } });
  const loader = new sdk.DefaultResourceLoader({ cwd, agentDir, settingsManager,
    noExtensions: true, noSkills: true, noContextFiles: true, noPromptTemplates: true,
    noThemes: true, disabledBuiltinExtensions: ["mcp"],
    additionalExtensionPaths: [fileURLToPath(new URL("../extensions/routing/session.ts", import.meta.url))] });
  await loader.reload();
  mkdirSync(sessionDir, { recursive: true });
  ({ session } = await sdk.createAgentSession({ cwd, agentDir, settingsManager, resourceLoader: loader,
    sessionManager: sdk.SessionManager.create(cwd, resolve(sessionDir)) }));
  const errors = [];
  await session.bindExtensions({ mode: "print", onError: (event) => errors.push(event.error) });
  for (const event of ["before_agent_start", "before_provider_request", "session_before_compact"])
    if (!session.extensionRunner.hasHandlers(event)) throw new Error("Routing guard failed to load");
  const id = session.sessionManager.getSessionId();
  console.log(JSON.stringify({ type: "routed_agent_loaded", mode, sessionId: id, piVersion: "1.8.0",
    ...(corrected && { protocol: "best-after-fix", platform: "Pi 1.8.0 with a local Google adapter patch",
      workspaceScope: process.env.ROUTED_SCOPE_CLASS, policyVersion: frozenPolicy?.version }) }));
  let promptFailed = false;
  try {
    await session.prompt(readFileSync(instructionPath, "utf8"));
    await session.waitForIdle();
  } catch (error) {
    promptFailed = true;
    if (error instanceof Error && /^Routing blocked: [a-z0-9-]+$/.test(error.message)) errors.push(error.message);
  }
  const evidence = session.sessionManager.getEntries().filter((entry) => entry.customType === "routing-economics");
  const summary = evidence.map((entry) => entry.data).findLast((entry) => entry.type === "trial_usage");
  const last = session.agent.state.messages.findLast((message) => message.role === "assistant");
  const completed = !promptFailed && !errors.length && last?.stopReason === "stop";
  writeFileSync(resolve(dirname(sessionDir), `routing-${id}.jsonl`),
    evidence.map((entry) => JSON.stringify({ ...entry.data,
      ...(entry.data.type === "subtask_start" ? { childSessionId: entry.data.sessionId } : {}),
      sessionId: id, mode, timestamp: entry.timestamp }))
      .concat(JSON.stringify({ type: "agent_outcome", sessionId: id, mode, completed, verifierOutcome: null })).join("\n") + "\n",
    { mode: 0o600 });
  console.log(JSON.stringify({ type: "routed_agent_done", mode, sessionId: id, completed, usage: summary?.usage ?? null,
    policyErrors: errors.filter((error) => /^Routing blocked: [a-z0-9-]+$/.test(error)) }));
  if (!completed) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error && /^Routing blocked: [a-z0-9-]+$/.test(error.message) ?
    error.message : "Routed evaluation failed before completion");
  process.exitCode = 1;
} finally {
  session?.dispose();
  rmSync(workspace, { recursive: true, force: true });
}
