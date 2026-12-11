import { appendFileSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

export const models = {
  first: { provider: "groq", id: "openai/gpt-oss-20b" },
  second: { provider: "openrouter", id: "nvidia/nemotron-3-ultra-550b-a55b:free" },
} as const;

type Target = { provider: string; id: string };
type Effort = Parameters<ExtensionAPI["setThinkingLevel"]>[0];

// Call only at a completed turn boundary. Pi owns context assembly and conversion.
export async function switchModel(
  pi: ExtensionAPI, ctx: ExtensionContext, target: Target, effort: Effort,
) {
  const model = ctx.modelRegistry.find(target.provider, target.id);
  if (!model) throw new Error(`Model absent from pinned catalog: ${target.provider}/${target.id}`);
  if (!(await pi.setModel(model))) throw new Error(`Authentication unavailable for ${target.provider}`);
  pi.setThinkingLevel(effort);
  return { provider: model.provider, model: model.id, thinkingLevel: pi.getThinkingLevel() };
}

// Only numeric usage/billing fields are retained, never headers or arbitrary payloads.
export function usageFields(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const key of [
    "prompt_tokens", "completion_tokens", "total_tokens", "cached_tokens",
    "prompt_cache_hit_tokens", "prompt_cache_miss_tokens", "reasoning_tokens",
    "cost", "total_cost", "upstream_inference_cost",
    "promptTokenCount", "candidatesTokenCount", "totalTokenCount",
    "cachedContentTokenCount", "thoughtsTokenCount", "toolUsePromptTokenCount",
  ]) {
    if (typeof source[key] === "number") result[key] = source[key];
  }
  for (const key of ["prompt_tokens_details", "completion_tokens_details", "cost_details"]) {
    const details = source[key];
    if (details && typeof details === "object") {
      result[key] = Object.fromEntries(Object.entries(details).filter(([, v]) => typeof v === "number"));
    }
  }
  return result;
}

export function captureCalls(pi: ExtensionAPI, tracePath: string) {
  let sessionId: string;
  let call = 0;
  let selectedEffort: string | null = null;
  let rawUsage: { source: string; usage: Record<string, unknown> }[] = [];
  let responseModels = new Set<string>();
  const write = (record: Record<string, unknown>) => appendFileSync(tracePath,
    JSON.stringify({ timestamp: new Date().toISOString(), sessionId, ...record }) + "\n");

  pi.on("session_start", (_event, ctx) => {
    sessionId = ctx.sessionManager.getSessionId();
    write({ type: "foundation_loaded", piVersion: "1.8.0" });
  });
  pi.on("turn_start", (_event, ctx) => {
    call++;
    rawUsage = [];
    responseModels = new Set();
    selectedEffort = pi.getThinkingLevel();
    write({ type: "call_start", call, selectedModel: ctx.model?.id ?? null,
      selectedProvider: ctx.model?.provider ?? null, selectedEffort });
  });
  pi.on("provider_stream_event", (event) => {
    if (!event.data || typeof event.data !== "object") return;
    const data = event.data as Record<string, any>;
    if (typeof data.model === "string") responseModels.add(data.model);
    if (typeof data.modelVersion === "string") responseModels.add(data.modelVersion);
    const candidates = [
      ["usage", data.usage], ["x_groq.usage", data.x_groq?.usage],
      ["usageMetadata", data.usageMetadata],
      ...(Array.isArray(data.choices) ? data.choices.map((choice: any, i: number) =>
        [`choices[${i}].usage`, choice.usage]) : []),
    ];
    for (const [source, value] of candidates) {
      const usage = usageFields(value);
      if (usage) rawUsage.push({ source, usage });
    }
  });
  pi.on("message_end", (event) => {
    if (event.message.role !== "assistant") return;
    const message = event.message;
    write({ type: "call_end", call, provider: message.provider, model: message.model,
      responseModel: message.responseModel ?? null, responseModels: [...responseModels],
      selectedEffort, thinkingLevel: message.thinkingLevel ?? null,
      providerThinkingLevel: message.providerThinkingLevel ?? null,
      usage: message.usage, rawProviderUsage: rawUsage,
      costProvenance: {
        components: "pi_catalog_estimates",
        total: message.usage.cost.totalFromProvider === true ? "provider_reported" : "pi_catalog_estimate",
        actualBilledTotal: message.usage.cost.totalFromProvider === true ? message.usage.cost.total : null,
      },
      stopReason: message.stopReason,
      text: message.content.filter((part) => part.type === "text").map((part) => part.text).join("\n"),
    });
  });
  pi.on("model_select", (event) => write({ type: "model_select", afterCall: call,
    previous: event.previousModel ? { provider: event.previousModel.provider, model: event.previousModel.id } : null,
    next: { provider: event.model.provider, model: event.model.id } }));
  return write;
}
