// Only the corrected, pinned Google route may serialize trusted Lightning history this way.
const googleModel = "gemini-3.1-flash-lite";
const foreignModel = "nvidia/nemotron-3.5-lightning-30b-a3b";

const fromLightning = (message) => message.role === "assistant" &&
  message.provider === "nvidia" && message.api === "openai-completions" && message.model === foreignModel &&
  message.stopReason !== "error" && message.stopReason !== "aborted";

function pairingError() {
  throw new Error("Unverified foreign function-call pairing for Google continuation");
}

/**
 * Identify calls before Pi normalizes ids and synthesizes placeholders for orphaned calls.
 * Only Google's first function call in each batch in the current user turn needs the marker.
 */
export function verifiedForeignSignatureIds(model, conversation, normalizeId) {
  const verified = new Set();
  if (model.provider !== "google" || model.api !== "google-generative-ai" || model.id !== googleModel) return verified;

  const currentTurn = conversation.slice(conversation.findLastIndex((message) => message.role === "user") + 1);
  const toolCalls = (message) => (message.content ?? []).filter((block) => block.type === "toolCall");
  const candidates = new Map();
  for (const [index, message] of currentTurn.entries()) {
    if (!fromLightning(message)) continue;
    const calls = toolCalls(message);
    if (!calls.length) continue;
    if (calls.some((call) => typeof call.id !== "string" || !call.id ||
        typeof call.name !== "string" || !call.name || call.thoughtSignature !== undefined)) pairingError();
    const pending = new Map(calls.map((call) => [call.id, call.name]));
    if (pending.size !== calls.length) pairingError();
    for (let next = index + 1; next < currentTurn.length; next++) {
      const response = currentTurn[next];
      if (response.role === "system") continue;
      if (response.role !== "toolResult") break;
      if (!pending.has(response.toolCallId) || pending.get(response.toolCallId) !== response.toolName) pairingError();
      pending.delete(response.toolCallId);
    }
    if (pending.size) pairingError();
    for (const call of calls) {
      if (candidates.has(call.id)) pairingError();
      candidates.set(call.id, normalizeId(call.id));
    }
    verified.add(normalizeId(calls[0].id));
  }
  if (!candidates.size) return verified;

  // Pi's id normalization is global across the replay. A candidate must still have
  // exactly one call and one result after that mapping, including against older turns.
  const wireCalls = new Map();
  const rename = new Map();
  const rawCalls = new Map();
  const increment = (counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const message of conversation) {
    if (message.role !== "assistant") continue;
    const emitted = message.stopReason !== "error" && message.stopReason !== "aborted";
    const native = message.provider === model.provider && message.api === model.api && message.model === model.id;
    for (const call of toolCalls(message)) {
      if (typeof call.id !== "string") pairingError();
      const id = native ? call.id : normalizeId(call.id);
      if (id !== call.id) rename.set(call.id, id);
      increment(rawCalls, call.id);
      if (emitted) increment(wireCalls, id);
    }
  }
  const wireResults = new Map();
  for (const message of conversation) {
    if (message.role === "toolResult")
      increment(wireResults, rename.get(message.toolCallId) ?? message.toolCallId);
  }
  for (const [origin, id] of candidates) {
    if (!id || rawCalls.get(origin) !== 1 || wireCalls.get(id) !== 1 || wireResults.get(id) !== 1) pairingError();
  }
  return verified;
}
