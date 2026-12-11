import { createHash } from "node:crypto";
import { resolve, sep } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { captureCalls } from "../extensions/foundation.ts";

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
    const expected = ctx.model?.provider === "google"
      ? "gemini-4-hydrogen" : "nvidia/nemotron-3-ultra-550b-a55b:free";
    if (payload.model !== expected) {
      ctx.abort();
      throw new Error("Unexpected validation model");
    }
    // Bound output only; Pi's system prompt, tools, history and signatures are retained.
    const bounded = ctx.model?.provider === "google"
      ? { ...payload, config: { ...payload.config, maxOutputTokens: 8192 } }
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
}
