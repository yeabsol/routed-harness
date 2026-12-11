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
import { decide, mayDispatch, modelKey, parsePolicy, type Facts, type Selection } from "./policy.ts";
import { checkedRoot, checkPath, inside, isSensitive, scanWorkspace } from "./scope.ts";
import { TaskSignals } from "./signals.ts";

type Command = { kind: "test" | "command"; argv: string[] };
const launcher = fileURLToPath(new URL("./exec-scope.py", import.meta.url));
const noShell = () => ({ result: { output: "Shell disabled in routed task scope",
  exitCode: 1, cancelled: false, truncated: false } });

function approvedTransport(model: NonNullable<ExtensionContext["model"]>) {
  if (Object.keys(model.headers ?? {}).length) return false;
  if (model.provider === "openrouter") return model.api === "openai-completions" &&
    model.baseUrl === "https://openrouter.ai/api/v1" && model.id.endsWith(":free");
  if (model.provider === "google") return model.api === "google-generative-ai" &&
    model.baseUrl === "https://generativelanguage.googleapis.com/v1beta";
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
  // These Pi paths can dispatch outside before_provider_request. Cancel at
  // their native preflight hooks, even when routing configuration is invalid.
  pi.on("session_before_compact", () => ({ cancel: true }));
  pi.on("session_before_tree", (event) => event.preparation.userWantsSummary ? { cancel: true } : undefined);
  pi.on("cache_warming_decision", () => ({ action: "stop" }));
  try {
    installRouting(pi);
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

function installRouting(pi: ExtensionAPI) {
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
  let signals = new TaskSignals(policy);
  let selection: Selection | undefined;
  let failure: string | undefined = "task-not-started";
  let scope: Facts["scope"] = "unknown";
  let expectedTools: string[] = [];
  let spendViolation = false;
  let responseStart: number | undefined;
  let slowResponse = false;
  const latencyMs = new Map<string, number>();
  let executing = 0;
  const context = new RoutingContext();
  let sequence = 0;
  let planned: { id: number; estimate: Estimate; generation: number } | undefined;
  let request: { id: number; selection: Selection; at: number; generation: number;
    wire: ReturnType<RoutingContext["wire"]>["wire"]; snapshot: ReturnType<RoutingContext["snapshot"]>;
    comparisonId: number | null; referenceUsd: number | null; predicted: {
      prompt: number; read: number; write: number; output: number;
    }; raw: Record<string, unknown> | null } | undefined;

  const trace = (type: string, data: Record<string, unknown>) => pi.appendEntry("routing-economics", { type, ...data });
  const projection = (ctx: ExtensionContext, system?: string, prompt?: string) =>
    context.snapshot(ctx.sessionManager.buildSessionProjection().messages, pi.getActiveTools(), system, prompt);

  function stop(ctx: ExtensionContext, rule: string) {
    failure = rule;
    ctx.abort();
    throw new Error(`Routing blocked: ${rule}`);
  }

  function facts(ctx: ExtensionContext): Facts {
    const available = new Set(policy.models.filter((entry) => {
      const model = ctx.modelRegistry.find(entry.provider, entry.id);
      return !!model && approvedTransport(model) && ctx.modelRegistry.hasConfiguredAuth(model);
    }).map(modelKey));
    return { scope, current: selection, active: executing > 0, available, free, spendViolation,
      cooldown: signals.cooldown, requiredTier: signals.mayStepDown ? 1 : signals.requiredTier,
      mayStepDown: signals.mayStepDown, latencyMs };
  }

  function workspaceReady(ctx: ExtensionContext): boolean {
    try {
      return !!root && realpathSync(ctx.cwd) === root &&
        (scope !== "routine" || !isSensitive(root, policy.sensitivePaths)) &&
        scanWorkspace(root, policy.sensitivePaths, scope === "routine");
    } catch { return false; }
  }

  async function apply(ctx: ExtensionContext, openingSystem?: string, openingPrompt?: string) {
    if (failure) return stop(ctx, failure);
    const snapshot = facts(ctx);
    const recommendation = engine({ models: policy.models, failedTest: signals.failedTests.size > 0,
      commandFailures: signals.commandFailures, commandThreshold: policy.stepUp.failedCommands, slowResponse });
    const decision = decide(policy, snapshot, recommendation);
    if (decision.action === "block") return stop(ctx, decision.rule);
    if (decision.action === "stay") return;
    const view = projection(ctx, openingSystem, openingPrompt);
    const now = Date.now();
    const current = selection;
    const proposed = { model: decision.model, effort: decision.effort };
    const stay = current ? context.estimate(pricing, current, view, now, current) : null;
    const change = context.estimate(pricing, proposed, view, now, current);
    const currentAllowed = !!current && mayDispatch(policy, snapshot, current);
    const deferred = !!stay && preferStaying(stay, change, currentAllowed, !currentAllowed);
    const id = ++sequence;
    planned = { id, estimate: deferred ? stay! : change, generation: context.generation };
    trace("comparison", { id, generation: context.generation, rule: decision.rule, mandatory: !currentAllowed,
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

  pi.registerTool({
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
        return { content: [{ type: "text", text: result.output || `Exit status: ${result.exitCode ?? "unavailable"}` }],
          details: { exitCode: result.exitCode }, isError: result.exitCode !== 0 };
      } finally { executing--; }
    },
  });

  pi.on("before_agent_start", async (event, ctx) => {
    signals = new TaskSignals(policy);
    selection = undefined;
    responseStart = undefined;
    slowResponse = false;
    latencyMs.clear();
    spendViolation = false;
    context.reset();
    request = undefined;
    planned = undefined;
    scope = configuredScope === "routine" || configuredScope === "sensitive" ? configuredScope : "unknown";
    failure = workspaceReady(ctx) ? undefined : "workspace-scope";
    expectedTools = ["read", "write", "edit", ...(commands.size ? ["routing_check"] : [])]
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

  function observeRequest(ctx: ExtensionContext, payload: Record<string, unknown>) {
    const selected = selection!;
    const at = Date.now();
    const { wire, snapshot, assembled } = context.wire(payload, ctx.model!.api, projection(ctx));
    const related = planned?.estimate.selection.model === selected.model &&
      planned.estimate.selection.effort === selected.effort ? planned : undefined;
    const preflight = related?.generation === context.generation ? related : undefined;
    const estimate = context.estimate(pricing, selected, snapshot, at, selected);
    const resolved = preflight?.estimate ?? estimate;
    const warmMatch = resolved.warmRead && estimate.warmRead < resolved.warmRead ? false :
      context.warmOnWire(selected, wire, resolved);
    const read = warmMatch ? resolved.warmRead : 0;
    const predicted = { ...resolved.buckets, read, write: Math.min(resolved.buckets.write ?? 0, resolved.buckets.prompt - read) };
    request = { id: ++sequence, selection: selected, at, generation: context.generation, wire, snapshot,
      comparisonId: related?.id ?? null, referenceUsd: warmMatch === false ? resolved.cold : resolved.referenceUsd,
      predicted, raw: null };
    planned = undefined;
    trace("request", { id: request.id, comparisonId: request.comparisonId, selection: selected,
      generation: request.generation, wireBytes: wire.bytes, wireToolPairs: wire.toolPairs, wireVisibleBlocks: wire.visibleBlocks,
      projectedPrompt: resolved.buckets.prompt, dispatchPromptEstimate: estimate.buckets.prompt,
      preflightInvalidatedByCompaction: !!related && !preflight,
      sourceContext: assembled ?? null, warmPrefixMatched: warmMatch, estimatedReferenceUsd: request.referenceUsd,
      cache: warmMatch === false ? "warm-projection-invalidated" : resolved.cache });
  }

  pi.on("before_provider_request", (event, ctx) => {
    if (failure) return stop(ctx, failure);
    const payload = event.payload as Record<string, unknown> | null;
    if (!selection || !ctx.model || !approvedTransport(ctx.model) || selection.model !== modelKey(ctx.model) ||
        selection.effort !== pi.getThinkingLevel() || !workspaceReady(ctx) ||
        executing || !mayDispatch(policy, facts(ctx), selection) ||
        pi.getActiveTools().some((tool) => !expectedTools.includes(tool)) ||
        !payload || payload.model !== ctx.model.id) return stop(ctx, "dispatch-policy");
    responseStart = performance.now();
    if (ctx.model.provider === "openrouter") {
      if ((payload.reasoning as { effort?: string } | undefined)?.effort !== selection.effort)
        return stop(ctx, "wire-effort");
      observeRequest(ctx, payload);
      return { ...payload, provider: { max_price: { prompt: 0, completion: 0, request: 0 } } };
    }
    // This policy permits only standard Google inference with the trusted free project.
    const config = payload.config as { thinkingConfig?: { thinkingLevel?: string } } | undefined;
    if (!config || "serviceTier" in config || "httpOptions" in config)
      return stop(ctx, "google-transport-override");
    if (config.thinkingConfig?.thinkingLevel?.toLowerCase() !== selection.effort)
      return stop(ctx, "wire-effort");
    observeRequest(ctx, payload);
  });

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
    if (event.toolName === "routing_check") return;
    const input = event.input as { path?: string };
    if (typeof input.path !== "string" || !checkPath(root, input.path, policy.sensitivePaths, scope === "routine"))
      return block;
    input.path = resolve(root, input.path);
  });

  pi.on("user_bash", noShell);

  pi.on("message_end", (event) => {
    if (event.message.role !== "assistant") return;
    const cost = event.message.usage.cost;
    if (cost.totalFromProvider === true && cost.total > 0) spendViolation = true;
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
      if (observed && success && request.generation === context.generation)
        context.record(request.selection, { at: request.at, usage: observed, snapshot: request.snapshot, wire: request.wire });
      else context.failedCall();
      trace("usage", { requestId: request.id, comparisonId: request.comparisonId, selection: request.selection,
        observed, predicted: request.predicted, tokenDrift: observed ? {
          prompt: observed.prompt - request.predicted.prompt,
          read: observed.read === null ? null : observed.read - request.predicted.read,
          write: observed.write === null ? null : observed.write - request.predicted.write,
          output: observed.output - request.predicted.output,
        } : null,
        billedUsd: cost.totalFromProvider === true && Number.isFinite(cost.total) && cost.total >= 0 ? cost.total : null,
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
  pi.on("agent_end", () => { failure = "task-ended"; });
}
