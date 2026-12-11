export const hydrogen = "gemini-4-hydrogen";
export const flashLite = "gemini-3.1-flash-lite";
export const nemotron = "nvidia/nemotron-3-ultra-550b-a55b:free";
export const kimi = "moonshotai/kimi-k3.1-pro";
export const nvidiaUrl = "https://integrate.api.nvidia.com/v1";
export const googleUrl = "https://generativelanguage.googleapis.com/v1beta";

// Pi 1.8.0 deliberately omits the generic reasoning-effort field on NVIDIA.
// Keep Kimi on the endpoint default instead of injecting custom transport fields.
export function nvidiaDefaultPayload(payload: Record<string, unknown>) {
  return !["reasoning_effort", "reasoning", "thinking", "chat_template_kwargs", "provider"]
    .some((key) => Object.hasOwn(payload, key));
}
