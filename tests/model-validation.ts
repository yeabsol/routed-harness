import { createHash } from "node:crypto";
import { resolve, sep } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { captureCalls } from "../extensions/foundation.ts";
import { flashLite, googleUrl, hydrogen, kimi, lightning, nemotron, nvidiaDefaultPayload, nvidiaUrl } from "../extensions/routing/providers.ts";
import { QuotaLedger, type Reservation } from "../extensions/routing/quota.ts";
import { TrialBudget } from "../extensions/routing/trial.ts";
import { candidateCoding, validationRequestLimit } from "./validation-protocol.ts";

// Validation driver only: no routing policy, model switching or context rewriting.
export default function (pi: ExtensionAPI) {
  const trace = process.env.ROUTED_TRACE;
  const work = process.env.ROUTED_VALIDATION_WORK;
  if (!trace || !work) throw new Error("Validation paths are required");
  const write = captureCalls(pi, trace);
  const target = process.env.ROUTED_VALIDATION_TARGET;
  const mode = process.env.ROUTED_VALIDATION_MODE;
  const lightningCoding = target === "nvidia-lightning" && mode === "coding";
  const limit = validationRequestLimit(target, mode);
  const paceCoding = candidateCoding(target, mode) && process.env.ROUTED_CANDIDATE_REGRESSION !== "yes";
  const ledger = new QuotaLedger();
  // Eight per minute is a local pacing ceiling, not a claimed NVIDIA quota.
  const rpm = Number(process.env.ROUTED_NVIDIA_RPM ?? 8);
  const day = Number(process.env.ROUTED_NVIDIA_RPD ?? limit);
  const pacing = paceCoding ? new TrialBudget(limit, lightningCoding ? { minute: Math.min(rpm, 8), day: Math.min(day, limit) } : undefined,
    ledger, true) : undefined;
  let reservation: Reservation | undefined;
  let reportedPrompt: number | undefined;
  if (lightningCoding) pi.on("before_agent_start", () => { pi.setActiveTools(["read", "write", "edit"]); });
  let requests = 0;
  pi.on("before_provider_request", (event, ctx) => {
    if (++requests > limit) {
      write({ type: "validation_request_limit", request: requests, limit });
      ctx.abort();
      throw new Error("Validation request limit reached");
    }
    const payload = event.payload as Record<string, any>;
    const provider = target === "nvidia-kimi" || target === "nvidia-lightning" ? "nvidia" : target === "google-flash-lite" ? "google" : ctx.model?.provider;
    const expected = target === "nvidia-lightning" ? lightning : target === "nvidia-kimi" ? kimi : target === "google-flash-lite" ? flashLite :
      provider === "google" ? hydrogen : nemotron;
    const nativeEndpoint = provider === "nvidia" ? nvidiaUrl : target === "google-flash-lite" ? googleUrl : null;
    const nativeApi = provider === "nvidia" ? "openai-completions" : "google-generative-ai";
    if (payload.model !== expected || provider !== ctx.model?.provider ||
        (nativeEndpoint && (ctx.model?.baseUrl !== nativeEndpoint || ctx.model?.api !== nativeApi)) ||
        (provider === "nvidia" && !nvidiaDefaultPayload(payload))) {
      ctx.abort();
      throw new Error("Unexpected validation model");
    }
    // Bound output only; Pi's system prompt, tools, history and signatures are retained.
    const bounded = provider === "google"
      ? { ...payload, config: { ...payload.config, maxOutputTokens: 8192 } }
      : provider === "nvidia" ? { ...payload, max_tokens: 8192 }
      : { ...payload, max_tokens: 8192, provider: { ...payload.provider,
        max_price: { prompt: 0, completion: 0, request: 0 } } };
    const serialized = JSON.stringify(bounded);
    const bytes = Buffer.byteLength(serialized);
    function recordRequest() {
      write({ type: "validation_request", request: requests, api: ctx.model?.api,
        provider: ctx.model?.provider, model: ctx.model?.id,
        bytes, sha256: createHash("sha256").update(serialized).digest("hex"),
        wireEffort: bounded.config?.thinkingConfig?.thinkingLevel ?? bounded.reasoning?.effort ?? null,
        maxOutputTokens: 8192 });
      return bounded;
    }
    if (!pacing || !provider) return recordRequest();
    return pacing.acquire(provider, Math.ceil(bytes / 4), expected,
      (waitMs) => write({ type: "validation_quota_wait", request: requests, waitMs }), () => true).then((result) => {
      if ("reason" in result) {
        write({ type: "validation_quota_blocked", request: requests, reason: result.reason });
        ctx.abort();
        throw new Error(`Validation quota guard: ${result.reason}`);
      }
      reservation = result;
      reportedPrompt = undefined;
      return recordRequest();
    });
  });
  pi.on("provider_stream_event", (event) => {
    const raw = event.data as { usageMetadata?: { promptTokenCount?: number } } | null;
    const input = raw?.usageMetadata?.promptTokenCount;
    if (typeof input === "number" && Number.isSafeInteger(input) && input >= 0) reportedPrompt = input;
  });
  pi.on("after_provider_response", (event) => {
    // Capture only numeric limit headers. Omit other headers and error bodies.
    const reportedLimits = Object.fromEntries(Object.entries(event.headers).filter(([key, value]) =>
      /^(?:x-)?ratelimit-limit(?:-(?:requests|tokens|requests-day|requests-minute))?$/i.test(key) && /^\d{1,10}$/.test(value)));
    write({ type: "validation_http", status: event.status, ...(Object.keys(reportedLimits).length ? { reportedLimits } : {}) });
  });
  pi.on("tool_call", (event) => {
    // Keep native tool declarations; this public fixture needs only file operations.
    if (!["read", "write", "edit"].includes(event.toolName))
      return { block: true, reason: "Validation permits fixture file tools only; tests run externally." };
    const input = event.input as { path?: string };
    const target = typeof input.path === "string" ? resolve(work, input.path) : "";
    if (!target.startsWith(resolve(work) + sep))
      return { block: true, reason: "Validation file tools are confined to the fixture." };
  });
  pi.on("tool_execution_end", (event) => write({ type: "validation_tool",
    tool: event.toolName, isError: event.isError, durationMs: event.durationMs ?? null }));
  pi.on("message_end", (event, ctx) => {
    if (event.message.role === "assistant" && reservation) {
      if (reservation.provider === "google" && reportedPrompt !== undefined)
        ledger.reconcile(reservation, reportedPrompt, Date.now());
      reservation = undefined;
    }
    if (event.message.role === "assistant" && event.message.usage.cost.totalFromProvider === true &&
        event.message.usage.cost.total > 0) ctx.abort();
  });
}
