import { createHash } from "node:crypto";
import { resolve, sep } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { captureCalls } from "../extensions/foundation.ts";
import { flashLite, googleUrl, hydrogen, kimi, nemotron, nvidiaDefaultPayload, nvidiaUrl } from "../extensions/routing/providers.ts";

// Validation driver only: no routing policy, model switching or context rewriting.
export default function (pi: ExtensionAPI) {
  const trace = process.env.ROUTED_TRACE;
  const work = process.env.ROUTED_VALIDATION_WORK;
  if (!trace || !work) throw new Error("Validation paths are required");
  const write = captureCalls(pi, trace);
  let requests = 0;
  pi.on("before_provider_request", (event, ctx) => {
    if (++requests > 8) {
      ctx.abort();
      throw new Error("Validation request limit reached");
    }
    const payload = event.payload as Record<string, any>;
    const target = process.env.ROUTED_VALIDATION_TARGET;
    const provider = target === "nvidia-kimi" ? "nvidia" : target === "google-flash-lite" ? "google" : ctx.model?.provider;
    const expected = target === "nvidia-kimi" ? kimi : target === "google-flash-lite" ? flashLite :
      provider === "google" ? hydrogen : nemotron;
    const nativeEndpoint = target === "nvidia-kimi" ? nvidiaUrl : target === "google-flash-lite" ? googleUrl : null;
    const nativeApi = target === "nvidia-kimi" ? "openai-completions" : "google-generative-ai";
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
    write({ type: "validation_request", request: requests, api: ctx.model?.api,
      provider: ctx.model?.provider, model: ctx.model?.id,
      bytes: Buffer.byteLength(serialized), sha256: createHash("sha256").update(serialized).digest("hex"),
      wireEffort: bounded.config?.thinkingConfig?.thinkingLevel ?? bounded.reasoning?.effort ?? null,
      maxOutputTokens: 8192 });
    return bounded;
  });
  pi.on("after_provider_response", (event) => {
    // Never log response headers, arbitrary error bodies or request credentials.
    write({ type: "validation_http", status: event.status });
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
    if (event.message.role === "assistant" && event.message.usage.cost.totalFromProvider === true &&
        event.message.usage.cost.total > 0) ctx.abort();
  });
}
