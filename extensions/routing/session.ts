import { spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { switchModel } from "../foundation.ts";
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
  if (root && [policyPath, launcher].some((path) => inside(root, path)))
    throw new Error("Trusted routing files must be outside the workspace");
  const policy = parsePolicy(readFileSync(policyPath, "utf8"));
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

  async function apply(ctx: ExtensionContext) {
    if (failure) return stop(ctx, failure);
    const snapshot = facts(ctx);
    const recommendation = engine({ models: policy.models, failedTest: signals.failedTests.size > 0,
      commandFailures: signals.commandFailures, commandThreshold: policy.stepUp.failedCommands, slowResponse });
    const decision = decide(policy, snapshot, recommendation);
    if (decision.action === "block") return stop(ctx, decision.rule);
    if (decision.action === "stay") return;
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

  pi.on("before_agent_start", async (_event, ctx) => {
    signals = new TaskSignals(policy);
    selection = undefined;
    responseStart = undefined;
    slowResponse = false;
    latencyMs.clear();
    spendViolation = false;
    scope = configuredScope === "routine" || configuredScope === "sensitive" ? configuredScope : "unknown";
    failure = workspaceReady(ctx) ? undefined : "workspace-scope";
    expectedTools = ["read", "write", "edit", ...(commands.size ? ["routing_check"] : [])]
      .filter((name) => pi.getAllTools().some((tool) => tool.name === name));
    pi.setActiveTools(expectedTools);
    await apply(ctx);
  });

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
      return { ...payload, provider: { max_price: { prompt: 0, completion: 0, request: 0 } } };
    }
    // This policy permits only standard Google inference with the trusted free project.
    const config = payload.config as { thinkingConfig?: { thinkingLevel?: string } } | undefined;
    if (!config || "serviceTier" in config || "httpOptions" in config)
      return stop(ctx, "google-transport-override");
    if (config.thinkingConfig?.thinkingLevel?.toLowerCase() !== selection.effort)
      return stop(ctx, "wire-effort");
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
    if (responseStart !== undefined && ["stop", "toolUse"].includes(event.message.stopReason)) {
      const duration = performance.now() - responseStart;
      slowResponse = duration > policy.latencyTargetMs;
      latencyMs.set(modelKey({ provider: event.message.provider, id: event.message.model }), duration);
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
