export const hydrogen = "gemini-4-hydrogen";
export const flashLite = "gemini-3.1-flash-lite";
export const nemotron = "nvidia/nemotron-3-ultra-550b-a55b:free";
export const kimi = "moonshotai/kimi-k3.1-pro";
export const lightning = "nvidia/nemotron-3.5-lightning-30b-a3b";
export const nvidiaUrl = "https://integrate.api.nvidia.com/v1";
export const googleUrl = "https://generativelanguage.googleapis.com/v1beta";

// Isolated validation model. NVIDIA owns the thinking defaults and no
// commercial Fireworks rates are passed to the native adapter.
export function lightningValidationModel(maxTokens: number) {
  return { id: lightning, name: "Nemotron 3.5 Lightning", provider: "nvidia",
    api: "openai-completions" as const, baseUrl: nvidiaUrl, reasoning: false, input: ["text" as const],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 1_000_000, maxTokens,
    compat: { supportsReasoningEffort: false, maxTokensField: "max_tokens" as const } };
}

// Pi 1.8.0 deliberately omits the generic reasoning-effort field on NVIDIA.
// Keep Kimi on the endpoint default instead of injecting custom transport fields.
export function nvidiaDefaultPayload(payload: Record<string, unknown>) {
  return !["reasoning_effort", "reasoning", "thinking", "reasoning_budget", "chat_template_kwargs", "provider"]
    .some((key) => Object.hasOwn(payload, key));
}
