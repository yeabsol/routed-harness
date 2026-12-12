import { spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { switchModel, usageFields } from "../foundation.ts";
import { RoutingContext } from "./context.ts";
import { observedUsage, parsePricing, preferStaying, profileFor, referenceCost, type Estimate } from "./economics.ts";
import { rules, weighted } from "./engines.ts";
import { decide, mandatoryFloor, mayDispatch, modelKey, parsePolicy, type Facts, type Selection, type Tier } from "./policy.ts";
import { checkedRoot, checkPath, inside, workspaceRejection, type WorkspaceRejection } from "./scope.ts";
import { TaskSignals } from "./signals.ts";
import { artifactPath, childLimits, runSubtask, specification } from "./subtask.ts";
import { TrialBudget } from "./trial.ts";
import { QuotaLedger, isRateLimitError, quotaError, retryDelay } from "./quota.ts";
import { googleUrl, nvidiaUrl, kimi, lightning, lightningValidationModel, nvidiaDefaultPayload } from "./providers.ts";

type Command = { kind: "test" | "command"; argv: string[] };
const launcher = fileURLToPath(new URL("./exec-scope.py", import.meta.url));
const noShell = () => ({ result: { output: "Shell disabled in routed task scope",
  exitCode: 1, cancelled: false, truncated: false } });

function approvedTransport(model: NonNullable<ExtensionContext["model"]>) {
  if (model.provider === "nvidia") return [kimi, lightning].includes(model.id) && model.api === "openai-completions" &&
    model.baseUrl === nvidiaUrl && Object.entries(model.headers ?? {})
      .every(([name, value]) => model.id === kimi && name.toUpperCase() === "NVCF-POLL-SECONDS" && value === "3600");
  if (Object.keys(model.headers ?? {}).length) return false;
  if (model.provider === "openrouter") return model.api === "openai-completions" &&
    model.baseUrl === "https://openrouter.ai/api/v1" && model.id.endsWith(":free");
  if (model.provider === "google") return model.api === "google-generative-ai" &&
    model.baseUrl === googleUrl;
  return false;
}

function runCommand(root: string, command: Command, signal?: AbortSignal) {
  return new Promise<{ exitCode: number | null; output: string }>((done) => {
    const child = spawn("/usr/bin/python3", ["-I", launcher, root, ...command.argv], {
      cwd: root, signal, detached: true, stdio: ["ignore", "pipe", "pipe", "pipe"],
      env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: "/nonexistent", LANG: "C.UTF-8",
        PYTHONDONTWRITEBYTECODE: "1", TMPDIR: root },
    });
    const output: Buffer[] = [];
    let size = 0;
    let unavailable = false;
    function stopGroup() {
      if (!child.pid) return;
      try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
    }
    function append(chunk: Buffer) {
      size += chunk.length;
      if (size <= 256 * 1024) output.push(chunk);
      else { unavailable = true; stopGroup(); }
    }
    const timeout = setTimeout(() => {
      unavailable = true;
      stopGroup();
      for (const pipe of child.stdio) pipe?.destroy();
    }, 30_000);
    child.stdout!.on("data", append);
    child.stderr!.on("data", append);
    child.stdio[3]!.on("data", () => { unavailable = true; });
    child.on("error", () => { unavailable = true; stopGroup(); });
    child.on("exit", stopGroup);
    child.on("close", (code) => {
      clearTimeout(timeout);
      // Exit status comes from the OS. Only the launcher can report setup
      // failure on fd 3, which closes when the approved command is executed.
      done({ exitCode: unavailable ? null : code, output: Buffer.concat(output).toString("utf8") });
    });
  });
}

export default function routing(pi: ExtensionAPI) {
  activate(pi);
}

function activate(pi: ExtensionAPI, runtime?: Runtime) {
  // These Pi paths can dispatch outside before_provider_request. Cancel at
  // their native preflight hooks, even when routing configuration is invalid.
  pi.on("session_before_compact", () => ({ cancel: true }));
  pi.on("session_before_tree", (event) => event.preparation.userWantsSummary ? { cancel: true } : undefined);
  pi.on("cache_warming_decision", () => ({ action: "stop" }));
  try {
    installRouting(pi, runtime ?? loadRuntime());
  } catch (error) {
    // Pi reports extension initialization errors and can otherwise continue.
    const block = (_event: unknown, ctx: ExtensionContext) => {
      ctx.abort();
      throw new Error("Routing blocked: invalid or unreadable trusted routing configuration", { cause: error });
    };
    pi.on("before_agent_start", block);
    pi.on("before_provider_request", block);
    pi.on("user_bash", noShell);
  }
}

function loadRuntime() {
  const engineId = process.env.ROUTED_ENGINE ?? "rules";
  if (engineId !== "rules" && engineId !== "weighted") throw new Error("Invalid ROUTED_ENGINE");
  const engine = engineId === "rules" ? rules : weighted;
  const commands = new Map<string, Command>();
  const root = process.env.ROUTED_SCOPE_ROOT ? checkedRoot(process.env.ROUTED_SCOPE_ROOT) : undefined;
  const bundledPolicy = fileURLToPath(new URL("../../policy/routing.v1.json", import.meta.url));
  const policyPath = realpathSync(process.env.ROUTED_POLICY_FILE ?? bundledPolicy);
  const pricingPath = realpathSync(fileURLToPath(new URL("../../policy/reference-pricing.v1.json", import.meta.url)));
  if (root && [policyPath, pricingPath, launcher].some((path) => inside(root, path)))
    throw new Error("Trusted routing files must be outside the workspace");
  const policy = parsePolicy(readFileSync(policyPath, "utf8"));
  const pricing = parsePricing(readFileSync(pricingPath, "utf8"));
  if (process.env.ROUTED_COMMANDS_FILE) {
    const path = realpathSync(process.env.ROUTED_COMMANDS_FILE);
    if (!root || inside(root, path)) throw new Error("Command configuration must be outside the workspace");
    const config = JSON.parse(readFileSync(path, "utf8"));
    for (const [id, value] of Object.entries(config) as [string, Command][]) {
      if (!/^[a-z0-9_-]+$/.test(id) || !value || !["command", "test"].includes(value.kind) ||
          !Array.isArray(value.argv) || !value.argv.length || !value.argv.every((part) => typeof part === "string") ||
          !isAbsolute(value.argv[0])) throw new Error("Invalid scoped command configuration");
      commands.set(id, value);
    }
  }
  const configuredScope = process.env.ROUTED_SCOPE_CLASS;
  const free = new Set((process.env.ROUTED_FREE_MODELS ?? "").split(",").filter(Boolean));
  const childFree = process.env.ROUTED_SUBTASK_FREE_MODELS === undefined ? free :
    new Set(process.env.ROUTED_SUBTASK_FREE_MODELS.split(",").filter((key) => free.has(key)));
  let artifacts: ReadonlySet<string> | undefined;
  if (process.env.ROUTED_SUBTASK_ARTIFACTS_FILE) {
    const file = realpathSync(process.env.ROUTED_SUBTASK_ARTIFACTS_FILE);
    if (!root || inside(root, file)) throw new Error("Artifact configuration must be outside the workspace");
    const paths: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(paths) || !paths.every(artifactPath)) throw new Error("Invalid artifact configuration");
    artifacts = new Set(paths);
  }
  const callLimit = process.env.ROUTED_TRIAL_CALL_LIMIT;
  const rpm = process.env.ROUTED_NVIDIA_RPM;
  const rpd = process.env.ROUTED_NVIDIA_RPD;
  if (callLimit !== undefined && !/^\d+$/.test(callLimit)) throw new Error("Invalid trial request limit");
  const permitGitMetadata = commands.size === 0 && process.env.ROUTED_EVAL_FILE_TOOLS_ONLY === "yes";
  const admission = { permitGitMetadata, opaqueSymlinks: permitGitMetadata && process.env.ROUTED_OPAQUE_SYMLINKS === "yes" };
  if (policy.fileErrors && (!permitGitMetadata || process.env.ROUTED_CORRECTED_BEST !== "yes" ||
      process.env.ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED !== "yes"))
    throw new Error("Experimental file-error policy is not authorized");
  return { engine, engineId, commands, root, policy, pricing, configuredScope, free, childFree, artifacts, admission,
    trial: new TrialBudget(callLimit === undefined ? Infinity : Number(callLimit),
      rpm !== undefined || rpd !== undefined ? { minute: Number(rpm), day: Number(rpd) } : undefined,
      new QuotaLedger(process.env.ROUTED_QUOTA_DIR), Boolean(process.env.ROUTED_QUOTA_DIR),
      process.env.ROUTED_GOOGLE_RESET_UTC === "8" ? 8 : undefined) };
}

type Runtime = ReturnType<typeof loadRuntime> & {
  child?: { floor: Tier; signal: AbortSignal; trace: (type: string, data: Record<string, unknown>) => void };
};

function installRouting(pi: ExtensionAPI, runtime: Runtime) {
  const { engine, engineId, commands, root, policy, pricing, configuredScope, free, childFree, artifacts, trial, child } = runtime;
  if (policy.models.some((model) => model.provider === "nvidia" && model.id === lightning && model.availability === "validated"))
    pi.registerProvider("nvidia", { baseUrl: nvidiaUrl, api: "openai-completions", apiKey: "$NVIDIA_API_KEY",
      models: [{ ...lightningValidationModel(8192), reasoning: true }] });
  const only = policy.models[0];
  const pinned = policy.models.length === 1 && only.efforts.length === 1 ?
    { model: modelKey(only), effort: only.efforts[0], confidence: 1 } : undefined;
  const fixedA = policy.models.find((model) => model.tier === 2) ?? only;
  const fixedChoice = { model: modelKey(fixedA), effort: fixedA.efforts.includes("high") ? "high" as const :
    fixedA.efforts[0], confidence: 1 };
  let routingOff = false;
  let recentDecision: { id: number; outcome: string; rule: string } | undefined;
  let receipt: (Record<string, unknown> & { pinnedA: { estimatedReferenceUsd: number | null } | null }) | undefined;
  let lastExplanation: { failedTest: boolean; commandFailures: number; file?: ReturnType<typeof fileSignal>;
    stay?: number | null; change?: number | null; current?: number | null } | undefined;
  function fileSignal() { return signals.fileSignal; }
  let signals = new TaskSignals(policy);
  let selection: Selection | undefined;
  let failure: string | undefined = "task-not-started";
  let scope: Facts["scope"] = "unknown";
  let workspaceReason: WorkspaceRejection | undefined;
  let expectedTools: string[] = [];
  let delegated = false;
  let childCalls = 0;
  let responseStart: number | undefined;
  let slowResponse = false;
  const latencyMs = new Map<string, number>();
  let executing = 0;
  const context = new RoutingContext();
  let sequence = 0;
  let planned: { id: number; estimate: Estimate; generation: number } | undefined;
  let request: { id: number; selection: Selection; at: number; generation: number;
    wire: ReturnType<RoutingContext["wire"]>["wire"]; snapshot: ReturnType<RoutingContext["snapshot"]>;
    comparisonId: number | null; decisionId: number | null; referenceUsd: number | null; predicted: {
      prompt: number; read: number; write: number; output: number;
    }; raw: Record<string, unknown> | null; reservation: import("./quota.ts").Reservation;
    throttled?: { delay: number | null } } | undefined;

  const trace = (type: string, data: Record<string, unknown>) => {
    pi.appendEntry("routing-economics", { type, ...data });
    child?.trace(type, data);
  };
  const projection = (ctx: ExtensionContext, system?: string, prompt?: string) =>
    context.snapshot(ctx.sessionManager.buildSessionProjection().messages, pi.getActiveTools(), system, prompt);

  function stop(ctx: ExtensionContext, rule: string) {
    failure = rule;
    ctx.abort();
    trace("policy_block", { rule, decisionId: recentDecision?.id ?? null, selection: selection ?? null,
      ...(rule === "workspace-scope" && workspaceReason ? { workspaceReason } : {}) });
    throw new Error(`Routing blocked: ${rule}`);
  }

  function facts(ctx: ExtensionContext): Facts {
    const available = new Set(policy.models.filter((entry) => {
      const model = ctx.modelRegistry.find(entry.provider, entry.id);
      return (!routingOff || modelKey(entry) === fixedChoice.model) && !!model &&
        approvedTransport(model) && ctx.modelRegistry.hasConfiguredAuth(model);
    }).map(modelKey));
    const fileFloor = signals.fileSignal.floorActive;
    return { scope, current: selection, active: executing > 0, available, free, spendViolation: trial.spendViolation,
      cooldown: signals.cooldown,
      requiredTier: child?.floor === 2 || fileFloor ? 2 : signals.mayStepDown ? 1 : signals.requiredTier,
      requiredEffort: fileFloor ? policy.fileErrors?.effort : undefined,
      mayStepDown: signals.mayStepDown && !fileFloor, latencyMs };
  }

  function workspaceReady(ctx: ExtensionContext): boolean {
    workspaceReason = workspaceRejection(root, ctx.cwd, policy.sensitivePaths, scope === "routine", runtime.admission);
    return workspaceReason === undefined;
  }

  async function apply(ctx: ExtensionContext, openingSystem?: string, openingPrompt?: string) {
    if (failure) return stop(ctx, failure);
    const snapshot = facts(ctx);
    const features = { failedTest: signals.failedTests.size > 0,
      commandFailures: signals.commandFailures, commandThreshold: policy.stepUp.failedCommands, slowResponse };
    const recommendation = (routingOff ? fixedChoice : pinned) ?? engine({ models: policy.models, ...features });
    const decision = decide(policy, snapshot, recommendation);
    const decisionId = ++sequence;
    recentDecision = { id: decisionId, outcome: decision.action, rule: decision.rule };
    lastExplanation = { failedTest: features.failedTest, commandFailures: features.commandFailures,
      ...(policy.fileErrors && { file: signals.fileSignal }) };
    trace("policy_decision", { id: decisionId, engine: routingOff || pinned ? "pinned" : engineId, features,
      recommendation, decision, scope: snapshot.scope, requiredTier: mandatoryFloor(policy, snapshot),
      ...(policy.fileErrors && { fileErrors: { ...signals.fileSignal, requiredEffort: snapshot.requiredEffort ?? null } }) });
    if (decision.action === "block") return stop(ctx, decision.rule);
    if (decision.action === "stay") return;
    const view = projection(ctx, openingSystem, openingPrompt);
    const now = Date.now();
    const current = selection;
    const proposed = { model: decision.model, effort: decision.effort };
    const stay = current ? context.estimate(pricing, current, view, now, current) : null;
    const change = context.estimate(pricing, proposed, view, now, current);
    lastExplanation.stay = stay?.referenceUsd ?? null;
    lastExplanation.change = change.referenceUsd;
    const currentAllowed = !!current && mayDispatch(policy, snapshot, current);
    const deferred = !!stay && preferStaying(stay, change, currentAllowed, !currentAllowed);
    if (deferred) recentDecision = { id: decisionId, outcome: "stay", rule: "reference-cost" };
    const id = ++sequence;
    planned = { id, estimate: deferred ? stay! : change, generation: context.generation };
    trace("comparison", { id, decisionId, generation: context.generation, rule: decision.rule, mandatory: !currentAllowed,
      proposal: proposed, outcome: deferred ? "stay-cost" : "select", stay, switch: change,
      deltaUsd: stay?.referenceUsd != null && change.referenceUsd != null ?
        change.referenceUsd - stay.referenceUsd : null });
    if (deferred) return;
    const model = policy.models.find((entry) => modelKey(entry) === decision.model)!;
    const previous = policy.models.find((entry) => modelKey(entry) === selection?.model);
    // Latch failure until the requested model and effective effort are verified.
    failure = "model-switch-failed";
    let chosen: Awaited<ReturnType<typeof switchModel>>;
    try { chosen = await switchModel(pi, ctx, model, decision.effort); }
    catch { return stop(ctx, failure); }
    if (chosen.provider !== model.provider || chosen.model !== model.id || chosen.thinkingLevel !== decision.effort)
      return stop(ctx, failure);
    selection = { model: decision.model, effort: decision.effort };
    if (previous && modelKey(previous) !== decision.model) signals.switched(previous.tier, model.tier);
    failure = undefined;
  }

  if (!child) pi.registerTool({
    name: "routing_check", label: "Run approved workspace command",
    description: `Run an operator-approved workspace command by ID. Available IDs: ${[...commands.keys()].join(", ") || "none"}.`,
    parameters: Type.Object({ id: Type.String() }, { additionalProperties: false }),
    async execute(_call, { id }, signal, _update, ctx) {
      const command = commands.get(id);
      if (!command || !root || failure || !workspaceReady(ctx))
        return { content: [{ type: "text", text: "Command refused by task scope" }], details: {}, isError: true };
      executing++;
      try {
        const result = await runCommand(root, command, signal);
        signals.outcome(id, command.kind, result.exitCode);
        return { content: [{ type: "text", text: `Exit status: ${result.exitCode ?? "unavailable"}${result.output ? "\n" + result.output : ""}` }],
          details: { exitCode: result.exitCode }, isError: result.exitCode !== 0 };
      } finally { executing--; }
    },
  });

  if (!child) {
    pi.registerCommand("route", { description: "Show the latest route and task accounting",
      handler: async (_args, ctx) => {
        const route = selection ? `Selected ${selection.model} at ${selection.effort} effort.` : "No model is selected.";
        const reasons: Record<string, string> = {
          "eligible-recommendation": "the recommendation met the policy requirements",
          "policy-selection": "policy chose an eligible model instead of the recommendation",
          hold: "the active-call or switch cooldown hold applies",
          "reference-cost": "the reference cost favored staying",
          "no-compliant-model": "no model met the current policy requirements",
          "active-ineligible": "an active tool held the route and the current model was ineligible",
          "zero-spend": "the zero-spend guard blocked inference",
        };
        const decision = recentDecision ?
          `Decision: ${recentDecision.outcome}. Reason: ${reasons[recentDecision.rule] ?? recentDecision.rule}.` :
          "No routing decision yet.";
        const info = lastExplanation;
        const signalsText = info ? `Failed test latch: ${info.failedTest ? "active" : "clear"}. Recent command failures: ${info.commandFailures}.` +
          (info.file ? ` File failures: ${info.file.failedTurns} of ${info.file.completedTurns} tracked turns. File-error tier floor: ${info.file.floorActive ? "active" : "clear"}.` : "") : "";
        const estimate = (value: number | null | undefined) => value == null ? "unavailable" : `$${value.toFixed(8)}`;
        const costs = info ? `Commercial reference estimates: stay ${estimate(info.stay)}, switch ${estimate(info.change)}, latest dispatch ${estimate(info.current)}.` : "";
        const pinnedEstimate = receipt?.pinnedA ?
          "Pinned A cold-input counterfactual: " + estimate(receipt.pinnedA.estimatedReferenceUsd) + "." : "";
        ctx.ui.notify([route, decision, signalsText, costs, pinnedEstimate].filter(Boolean).join("\n"), "info");
      } });
    pi.registerCommand("route-off", { description: "Pin the high-tier route for the next task",
      handler: async (_args, ctx) => {
        if (!ctx.isIdle()) { ctx.ui.notify("Wait for the current task to finish.", "warning"); return; }
        routingOff = true;
        ctx.ui.notify(`Next task pinned to ${fixedChoice.model}; policy remains active.`, "info");
      } });
  }

  if (!child && artifacts) pi.registerTool({
    name: "route_subtask", label: "Delegate bounded read-only analysis",
    description: `Ask a fresh Pi session to inspect a written specification. It can only read named approved artifacts. Approved paths: ${[...artifacts].slice(0, 32).join(", ") || "none"}.`,
    parameters: specification,
    async execute(_call, spec, signal, _update, ctx) {
      if (!root || failure || routingOff || trial.spendViolation || delegated || executing || !ctx.model || !workspaceReady(ctx))
        return { content: [{ type: "text", text: "Subtask refused by parent policy or task limit" }],
          details: { status: "refused" }, isError: true };
      const parentSessionId = ctx.sessionManager.getSessionId();
      const floor = mandatoryFloor(policy, facts(ctx));
      const decisions: Record<string, unknown>[] = [];
      delegated = true;
      executing++;
      try {
        const result = await runSubtask(spec, { source: root, paths: policy.sensitivePaths, allowed: artifacts,
          routine: scope === "routine", model: ctx.model, signal,
          factory: (cwd, signal) => (api) => activate(api, { ...runtime, root: cwd, commands: new Map(), free: childFree,
            artifacts: undefined, child: { floor, signal, trace: (type, data) => {
              if (["policy_decision", "comparison", "request", "usage", "quota_wait", "quota_throttle"].includes(type))
                decisions.push({ type, ...data });
            } } }),
          onStart: (details) => trace("subtask_start", { parentSessionId, floor, ...details }),
        });
        const records = result.sessionId ? trial.records(result.sessionId) : [];
        const usage = result.sessionId ? trial.summary(result.sessionId) : null;
        const details = { ...result, parentSessionId, floor, usage };
        trace("subtask_end", { parentSessionId, childSessionId: result.sessionId, status: result.status,
          diagnostic: result.diagnostic, usage, records, decisions });
        return { content: [{ type: "text", text: JSON.stringify(details) }], details,
          isError: result.status !== "completed" };
      } finally { executing--; }
    },
  });

  pi.on("before_agent_start", async (event, ctx) => {
    signals = new TaskSignals(policy);
    selection = undefined;
    responseStart = undefined;
    slowResponse = false;
    latencyMs.clear();
    delegated = false;
    receipt = undefined;
    recentDecision = undefined;
    lastExplanation = undefined;
    if (!child) trial.beginTask();
    context.reset();
    request = undefined;
    planned = undefined;
    scope = configuredScope === "routine" || configuredScope === "sensitive" ? configuredScope : "unknown";
    failure = workspaceReady(ctx) ? undefined : "workspace-scope";
    expectedTools = (child ? ["read"] : ["read", "write", "edit", ...(commands.size ? ["routing_check"] : []),
      ...(artifacts && !routingOff ? ["route_subtask"] : [])])
      .filter((name) => pi.getAllTools().some((tool) => tool.name === name));
    pi.setActiveTools(expectedTools);
    await apply(ctx, event.systemPrompt, event.messageType === "user" ? event.prompt : undefined);
  });

  pi.on("context_with_system", (event, ctx) => {
    if (ctx.model) context.observeContext(event.messages, ctx.model);
  });

  pi.on("session_compact", (event) => {
    context.compact();
    request = undefined;
    trace("compaction", { generation: context.generation, reason: event.reason, willRetry: event.willRetry });
  });

  async function observeRequest(ctx: ExtensionContext, payload: Record<string, unknown>, active: () => boolean) {
    const selected = selection!;
    const { wire, snapshot, assembled } = context.wire(payload, ctx.model!.api, projection(ctx));
    const related = planned?.estimate.selection.model === selected.model &&
      planned.estimate.selection.effort === selected.effort ? planned : undefined;
    const preflight = related?.generation === context.generation ? related : undefined;
    const estimate = context.estimate(pricing, selected, snapshot, Date.now(), selected);
    const reservation = await trial.acquire(ctx.model!.provider, estimate.buckets.prompt, ctx.model!.id,
      (waitMs) => trace("quota_wait", { provider: ctx.model!.provider, waitMs }), active, child?.signal);
    if ("reason" in reservation) return stop(ctx,
      reservation.reason === "dispatch-policy" && workspaceReason ? "workspace-scope" : reservation.reason);
    const at = reservation.at;
    responseStart = performance.now();
    const resolved = preflight?.estimate ?? estimate;
    const warmMatch = resolved.warmRead && estimate.warmRead < resolved.warmRead ? false :
      context.warmOnWire(selected, wire, resolved);
    const read = warmMatch ? resolved.warmRead : 0;
    const predicted = { ...resolved.buckets, read, write: Math.min(resolved.buckets.write ?? 0, resolved.buckets.prompt - read) };
    request = { id: ++sequence, selection: selected, at, generation: context.generation, wire, snapshot,
      comparisonId: related?.id ?? null, decisionId: recentDecision?.id ?? null,
      referenceUsd: warmMatch === false ? resolved.cold : resolved.referenceUsd,
      predicted, raw: null, reservation };
    planned = undefined;
    if (lastExplanation) lastExplanation.current = request.referenceUsd;
    trace("request", { id: request.id, comparisonId: request.comparisonId, decisionId: request.decisionId, selection: selected,
      generation: request.generation, wireBytes: wire.bytes, wireToolPairs: wire.toolPairs, wireVisibleBlocks: wire.visibleBlocks,
      projectedPrompt: resolved.buckets.prompt, dispatchPromptEstimate: estimate.buckets.prompt,
      preflightInvalidatedByCompaction: !!related && !preflight,
      sourceContext: assembled ?? null, warmPrefixMatched: warmMatch, estimatedReferenceUsd: request.referenceUsd,
      cache: warmMatch === false ? "warm-projection-invalidated" : resolved.cache });
  }

  async function guardAccounting(ctx: ExtensionContext, payload: Record<string, unknown>, active: () => boolean) {
    try { await observeRequest(ctx, payload, active); }
    catch (error) {
      if (failure) throw error;
      return stop(ctx, "trial-preflight");
    }
  }

  pi.on("before_provider_request", async (event, ctx) => {
    if (failure) return stop(ctx, failure);
    if (child && childCalls >= childLimits.calls) return stop(ctx, "subtask-call-limit");
    const payload = event.payload as Record<string, unknown> | null;
    const selected = selection;
    workspaceReason = undefined;
    const active = () => !failure && workspaceReady(ctx) && !!selection && selection === selected && !!ctx.model &&
        approvedTransport(ctx.model) && selection.model === modelKey(ctx.model) &&
        selection.effort === pi.getThinkingLevel() && !executing &&
        mayDispatch(policy, facts(ctx), selection) && pi.getActiveTools().every((tool) => expectedTools.includes(tool));
    if (!selection || !ctx.model || !active() || !payload || payload.model !== ctx.model.id)
      return stop(ctx, workspaceReason ? "workspace-scope" : "dispatch-policy");
    if (ctx.model.provider === "openrouter") {
      if ((payload.reasoning as { effort?: string } | undefined)?.effort !== selection.effort)
        return stop(ctx, "wire-effort");
      const bounded = { ...payload, ...(child ? { max_tokens: childLimits.outputTokens } : {}),
        provider: { max_price: { prompt: 0, completion: 0, request: 0 } } };
      await guardAccounting(ctx, bounded, active);
      if (child) childCalls++;
      return bounded;
    }
    if (ctx.model.provider === "nvidia") {
      if (selection.effort !== "low" || !nvidiaDefaultPayload(payload)) return stop(ctx, "nvidia-wire-effort");
      const bounded = child ? { ...payload, max_tokens: childLimits.outputTokens } : payload;
      await guardAccounting(ctx, bounded, active);
      if (child) childCalls++;
      return bounded;
    }
    // This policy permits only standard Google inference with the trusted free project.
    const config = payload.config as { thinkingConfig?: { thinkingLevel?: string } } | undefined;
    if (!config || "serviceTier" in config || "httpOptions" in config)
      return stop(ctx, "google-transport-override");
    if (config.thinkingConfig?.thinkingLevel?.toLowerCase() !== selection.effort)
      return stop(ctx, "wire-effort");
    const bounded = child ? { ...payload, config: { ...config, maxOutputTokens: childLimits.outputTokens } } : payload;
    await guardAccounting(ctx, bounded, active);
    if (child) childCalls++;
    return bounded;
  });

  pi.on("after_provider_response", (event) => {
    if (request && event.status === 429) request.throttled = { delay: retryDelay(event.headers, Date.now()) };
  });

  function recordThrottle(message = "", terminalProviderError = false) {
    if (!request || (!request.throttled && !(terminalProviderError && isRateLimitError(message)))) return;
    const { kind, delay } = quotaError(message, request.throttled?.delay ?? null);
    trial.throttle(request.reservation.provider, kind, delay);
    trace("quota_throttle", { provider: request.reservation.provider, status: 429, kind, retryMs: delay });
    request.throttled = undefined;
  }

  pi.on("provider_stream_event", (event) => {
    if (!request || request.selection.model !== modelKey({ provider: event.provider, id: event.model }) ||
        !event.data || typeof event.data !== "object") return;
    const raw = event.data as { usageMetadata?: unknown; usage?: unknown; choices?: { usage?: unknown }[] };
    const usage = usageFields(event.provider === "google" ? raw.usageMetadata : raw.usage ?? raw.choices?.[0]?.usage);
    if (usage && (event.provider === "google" ? "promptTokenCount" in usage : "prompt_tokens" in usage))
      request.raw = usage;
  });

  pi.on("tool_call", (event, ctx) => {
    const block = { block: true, reason: "Tool or path is outside the approved task scope" };
    if (!root || failure || !workspaceReady(ctx) || !expectedTools.includes(event.toolName) ||
        event.parentToolCallId) return block;
    if (event.toolName === "routing_check" || event.toolName === "route_subtask") return;
    const input = event.input as { path?: string };
    if (typeof input.path !== "string" || !checkPath(root, input.path, policy.sensitivePaths, scope === "routine"))
      return block;
    input.path = resolve(root, input.path);
    if (["read", "write", "edit"].includes(event.toolName)) signals.approveFile(event.toolCallId, event.toolName);
  });

  if (policy.fileErrors) pi.on("tool_execution_end", (event) => {
    signals.fileResult(event.toolCallId, event.toolName, event.isError);
  });

  pi.on("user_bash", noShell);

  pi.on("message_end", (event, ctx) => {
    if (event.message.role !== "assistant") return;
    if (request?.selection.model === modelKey({ provider: event.message.provider, id: event.message.model }))
      recordThrottle(event.message.errorMessage, event.message.stopReason === "error");
    const cost = event.message.usage.cost;
    const billedUsd = cost.totalFromProvider === true && Number.isFinite(cost.total) && cost.total >= 0 ? cost.total : null;
    if (billedUsd !== null && billedUsd > 0) trial.spendViolation = true;
    const success = ["stop", "toolUse"].includes(event.message.stopReason);
    if (responseStart !== undefined && success) {
      const duration = performance.now() - responseStart;
      slowResponse = duration > policy.latencyTargetMs;
      latencyMs.set(modelKey({ provider: event.message.provider, id: event.message.model }), duration);
    }
    if (request && request.selection.model === modelKey({ provider: event.message.provider, id: event.message.model })) {
      const observed = request.raw ? observedUsage(event.message.provider, request.raw, cost) : null;
      const profile = profileFor(pricing, request.selection.model, request.at);
      const actualReferenceUsd = observed && profile ? referenceCost(observed, profile.rates) : null;
      trial.record({ sessionId: ctx.sessionManager.getSessionId(), requestId: request.id, provider: event.message.provider,
        model: request.selection.model,
        observed, billedUsd, referenceUsd: actualReferenceUsd }, request.reservation);
      if (observed && success && request.generation === context.generation)
        context.record(request.selection, { at: request.at, usage: observed, snapshot: request.snapshot, wire: request.wire });
      else context.failedCall();
      trace("usage", { requestId: request.id, comparisonId: request.comparisonId, decisionId: request.decisionId,
        selection: request.selection,
        observed, predicted: request.predicted, tokenDrift: observed ? {
          prompt: observed.prompt - request.predicted.prompt,
          read: observed.read === null ? null : observed.read - request.predicted.read,
          write: observed.write === null ? null : observed.write - request.predicted.write,
          output: observed.output - request.predicted.output,
        } : null,
        billedUsd,
        actualReferenceUsd, estimatedReferenceUsd: request.referenceUsd,
        driftUsd: actualReferenceUsd !== null && request.referenceUsd !== null ? actualReferenceUsd - request.referenceUsd : null });
      request = undefined;
    }
    responseStart = undefined;
  });

  pi.on("turn_end", async (event, ctx) => {
    const success = event.outcome === "completed" && event.message.role === "assistant" &&
      ["stop", "toolUse"].includes(event.message.stopReason);
    signals.completeTurn(success);
    if (success && event.message.role === "assistant" && event.message.stopReason === "toolUse") await apply(ctx);
  });
  pi.on("agent_end", (_event, ctx) => {
    recordThrottle();
    const sessionId = ctx.sessionManager.getSessionId();
    if (request) trial.record({ sessionId, requestId: request.id, provider: request.reservation.provider,
      model: request.selection.model, observed: null, billedUsd: null, referenceUsd: null }, request.reservation);
    request = undefined;
    if (!child) {
      const usage = trial.summary();
      const modelMix: Record<string, number> = {};
      for (const row of trial.records()) modelMix[row.model] = (modelMix[row.model] ?? 0) + 1;
    const profile = fixedA.tier === 2 ? profileFor(pricing, fixedChoice.model, Date.now()) : undefined;
      const counterfactual = profile && usage.calls && usage.prompt.total !== null && usage.output.total !== null ?
        referenceCost({ prompt: usage.prompt.total, read: 0, write: 0, output: usage.output.total }, profile.rates) : null;
      receipt = { sessionId, usage, modelMix,
        cacheHitRate: usage.cacheRead.total !== null && usage.prompt.total ? usage.cacheRead.total / usage.prompt.total : null,
        pinnedA: fixedA.tier === 2 ? { model: fixedChoice.model, estimatedReferenceUsd: counterfactual,
          assumption: "Observed total token volumes repriced on pinned A, cold input, no cache writes" } : null };
      trace("trial_usage", receipt);
    }
    failure = "task-ended";
  });
}
