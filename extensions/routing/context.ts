import { createHmac, randomBytes } from "node:crypto";
import { profileFor, referenceCost, type Estimate, type Observed, type PriceProfile } from "./economics.ts";
import type { Selection } from "./policy.ts";

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue => value && typeof value === "object" ? value as RecordValue : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const routeKey = ({ model, effort }: Selection) => JSON.stringify([model, effort]);
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value ?? null));
type Segment = { hash: string; bytes: number };
type Snapshot = { branch: Segment[]; tools: string; bytes: number };
type Wire = { segments: Segment[]; bytes: number; toolPairs: number; visibleBlocks: number };
type Observation = { at: number; wire: Wire; snapshot: Snapshot; usage: Observed };

function commonBytes(a: Segment[], b: Segment[]) {
  let total = 0;
  for (let i = 0; i < a.length && i < b.length && a[i].hash === b[i].hash; i++) total += a[i].bytes;
  return total;
}

function pairCount(calls: unknown[], results: unknown[]) {
  const waiting = calls.map((value) => String(value));
  let matched = 0;
  for (const result of results) {
    const index = waiting.indexOf(String(result));
    if (index < 0) continue;
    waiting.splice(index, 1);
    matched++;
  }
  return matched;
}

export class RoutingContext {
  generation = 0;
  private key = randomBytes(32);
  private readonly history = new Map<string, Observation>();
  private last: string | undefined;
  private assembled: { foreignThinking: number; foreignSignatures: number; toolPairs: number; visible: string[] } | undefined;
  private promptOverhead = 0;

  compact() {
    this.generation++;
    this.reset();
  }

  reset() {
    this.history.clear();
    this.key = randomBytes(32);
    this.last = undefined;
    this.assembled = undefined;
    this.promptOverhead = 0;
  }

  private segment(value: unknown): Segment {
    const text = JSON.stringify(value ?? null);
    return { hash: createHmac("sha256", this.key).update(text).digest("hex"), bytes: Buffer.byteLength(text) };
  }

  observeContext(messages: readonly unknown[], route: { provider: string; id: string; api: string }) {
    let foreignThinking = 0, foreignSignatures = 0;
    const calls: unknown[] = [], results: unknown[] = [];
    const visible: string[] = [];
    for (const value of messages) {
      const message = object(value);
      if (message.role === "toolResult" && message.toolCallId) results.push(message.toolCallId);
      if (message.role !== "assistant") continue;
      const foreign = message.provider !== route.provider || message.model !== route.id || message.api !== route.api;
      for (const value of list(message.content)) {
        const block = object(value);
        if (block.type === "text" && typeof block.text === "string" && block.text)
          visible.push(this.segment(block.text).hash);
        if (block.type === "toolCall" && block.id) calls.push(block.id);
        if (foreign && block.type === "thinking") foreignThinking++;
        if (foreign && (block.thinkingSignature || block.textSignature || block.thoughtSignature)) foreignSignatures++;
      }
    }
    this.assembled = { foreignThinking, foreignSignatures, toolPairs: pairCount(calls, results), visible };
  }

  snapshot(messages: readonly unknown[], tools: readonly string[], nextSystem?: string, nextPrompt?: string): Snapshot {
    const branch = messages.map((value) => {
      const message = object(value);
      return this.segment([message.role, message.content, message.summary, message.toolCallId, message.toolName]);
    });
    const branchBytes = branch.reduce((total, entry) => total + entry.bytes, 0);
    const header = nextSystem === undefined ? this.promptOverhead : bytes(nextSystem);
    return { branch, tools: this.segment(tools).hash, bytes: header + branchBytes + bytes(tools) +
      (nextPrompt === undefined ? 0 : bytes(nextPrompt)) };
  }

  wire(payload: RecordValue, api: string, snapshot: Snapshot) {
    const calls: unknown[] = [], results: unknown[] = [];
    const visible: string[] = [];
    const noteText = (text: unknown) => {
      if (typeof text === "string" && text) visible.push(this.segment(text).hash);
    };
    let header: unknown, messages: unknown[];
    if (api === "google-generative-ai") {
      const config = object(payload.config);
      header = [config.systemInstruction, config.tools, config.toolConfig];
      messages = list(payload.contents);
      for (const message of messages) {
        for (const value of list(object(message).parts)) {
          const part = object(value);
          if (object(message).role === "model" && part.thought !== true) noteText(part.text);
          if (part.functionCall) {
            const call = object(part.functionCall);
            if (call.id || call.name) calls.push(call.id ?? call.name);
          }
          if (part.functionResponse) {
            const result = object(part.functionResponse);
            if (result.id || result.name) results.push(result.id ?? result.name);
          }
        }
      }
    } else {
      header = [payload.tools, payload.tool_choice];
      messages = list(payload.messages);
      for (const value of messages) {
        const message = object(value);
        if (message.role === "assistant") {
          noteText(message.content);
          for (const item of list(message.content)) noteText(object(item).text);
        }
        for (const value of list(message.tool_calls)) {
          const call = object(value);
          if (call.id) calls.push(call.id);
        }
        if (message.role === "tool" && message.tool_call_id) results.push(message.tool_call_id);
      }
    }
    const segments = [this.segment(header), ...messages.map((message) => this.segment(message))];
    const wire = { segments, bytes: segments.reduce((total, item) => total + item.bytes, 0),
      toolPairs: pairCount(calls, results), visibleBlocks: visible.length };
    const overhead = bytes(header) +
      messages.filter((value) => ["system", "developer"].includes(String(object(value).role)))
        .reduce<number>((total, item) => total + bytes(item), 0);
    const adjusted = { ...snapshot, bytes: snapshot.bytes - this.promptOverhead + overhead };
    this.promptOverhead = overhead;
    const assembled = this.assembled;
    this.assembled = undefined;
    return { wire, snapshot: adjusted, assembled: assembled ? {
      foreignThinking: assembled.foreignThinking, foreignSignatures: assembled.foreignSignatures,
      toolPairs: assembled.toolPairs, visibleBlocks: assembled.visible.length,
      visibleBlocksMatchedExactly: pairCount(assembled.visible, visible),
    } : undefined };
  }

  estimate(profiles: PriceProfile[], selection: Selection, snapshot: Snapshot, now: number, current?: Selection): Estimate {
    const profile = profileFor(profiles, selection.model, now);
    const prior = this.history.get(routeKey(selection));
    const compatible = !!current && routeKey(current) === routeKey(selection) && this.last === routeKey(selection);
    const prompt = Math.max(1, prior ? Math.ceil(prior.usage.prompt * snapshot.bytes / Math.max(1, prior.snapshot.bytes)) :
      Math.ceil(snapshot.bytes / 4));
    const output = prior ? prior.usage.output : 256;
    let cache = "no-observation", warmRead = 0;
    if (current && !compatible) cache = current.model === selection.model ? "effort-or-route-changed" : "model-changed";
    if (prior && compatible && profile) {
      const prefix = commonBytes(prior.snapshot.branch, snapshot.branch);
      const previousBytes = prior.snapshot.branch.reduce((total, item) => total + item.bytes, 0);
      const lifetime = Math.min(profile.cache.providerLifetimeMs ?? Infinity, profile.cache.observationWindowMs);
      if (now < prior.at || now - prior.at >= lifetime) cache = "expired";
      else if (prior.snapshot.tools !== snapshot.tools || prefix !== previousBytes) cache = "prefix-changed";
      else if (prompt < (profile.cache.minPrompt ?? 0)) cache = "below-minimum";
      else if (prior.usage.read === null) cache = "unknown";
      else if (prior.usage.read === 0) cache = "reported-miss";
      else {
        warmRead = Math.max(0, Math.min(prior.usage.read, prior.usage.prompt, prompt - profile.cache.trailing));
        cache = warmRead ? "possible-warm" : "no-reusable-tokens";
      }
    }
    // Writes are projected only from a prior sample for the same model and effort.
    // No-write fallback remains explicitly conditional when the tariff is unknown.
    const write = Math.min(prompt, prior?.usage.write ?? 0);
    const buckets = { prompt, read: 0, write, output };
    const cold = profile ? referenceCost(buckets, profile.rates) : null;
    const warm = profile && warmRead > 0 ? referenceCost({
      ...buckets, read: warmRead, write: Math.min(write, prompt - warmRead),
    }, profile.rates) : null;
    let writeScenario: Estimate["writeScenario"] = "no-profile";
    if (profile) {
      if (profile.rates.write === null) writeScenario = "unknown-tariff";
      else if (profile.rates.write !== profile.rates.input && prior?.usage.write == null) writeScenario = "unknown-volume";
      else writeScenario = "priced";
    }
    return { selection, profile: profile?.name ?? null, cold, warm, buckets, warmRead, cache,
      outputSource: prior ? "last-same-model-effort" : "assumed-256",
      promptSource: prior ? "calibrated-byte-ratio" : "assumed-4-bytes-per-token",
      writeSource: prior?.usage.write == null ? "assumed-zero" : "last-same-model-effort",
      writeScenario,
      referenceUsd: warm ?? cold };
  }

  warmOnWire(selection: Selection, wire: Wire, estimate: Estimate) {
    const prior = this.history.get(routeKey(selection));
    if (!prior || !estimate.warmRead) return null;
    const matched = commonBytes(prior.wire.segments, wire.segments);
    if (!matched || !prior.wire.bytes) return false;
    return Math.floor(prior.usage.prompt * matched / prior.wire.bytes) >= estimate.warmRead;
  }

  record(selection: Selection, observation: Observation) {
    this.last = routeKey(selection);
    this.history.set(this.last, observation);
  }

  failedCall() { this.last = undefined; }
}
