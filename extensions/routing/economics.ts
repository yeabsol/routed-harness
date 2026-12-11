import type { Selection } from "./policy.ts";

export type Buckets = { prompt: number; read: number | null; write: number | null; output: number };
type Rates = { input: number; read: number; write: number | null; output: number };
export type PriceProfile = {
  model: string; name: string; source: string; from: string; until?: string; rates: Rates;
  cache: { minPrompt: number | null; trailing: number; providerLifetimeMs: number | null; observationWindowMs: number };
};
export type Observed = Buckets & { billedUsd: number | null };
export type Estimate = {
  selection: Selection; profile: string | null; cold: number | null; warm: number | null;
  buckets: Buckets; warmRead: number; cache: string; outputSource: string; promptSource: string;
  writeSource: "last-same-model-effort" | "assumed-zero";
  writeScenario: "priced" | "unknown-tariff" | "unknown-volume" | "no-profile";
  referenceUsd: number | null;
};

export const tokens = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
const money = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const date = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));

export function parsePricing(text: string): PriceProfile[] {
  const config = JSON.parse(text) as { version: number; profiles: PriceProfile[] };
  if (config?.version !== 1 || !Array.isArray(config.profiles)) throw new Error("Invalid reference pricing");
  for (const entry of config.profiles) {
    const { rates, cache } = entry ?? {};
    if (!entry?.model || !entry.name || !entry.source?.startsWith("https://") ||
        !date(entry.from) || (entry.until !== undefined && (!date(entry.until) || entry.until <= entry.from)) ||
        !rates || !money(rates.input) || !money(rates.read) || !money(rates.output) ||
        (rates.write !== null && !money(rates.write)) ||
        !cache || tokens(cache.trailing) === null || !tokens(cache.observationWindowMs) ||
        (cache.minPrompt !== null && !tokens(cache.minPrompt)) ||
        (cache.providerLifetimeMs !== null && !tokens(cache.providerLifetimeMs))) throw new Error("Invalid reference pricing profile");
  }
  return config.profiles;
}

export function profileFor(profiles: PriceProfile[], model: string, now: number) {
  const day = new Date(now).toISOString().slice(0, 10);
  return profiles.filter((entry) => entry.model === model && entry.from <= day && (!entry.until || day < entry.until))
    .sort((a, b) => b.from.localeCompare(a.from))[0];
}

export function referenceCost(count: Buckets, rates: Rates): number | null {
  const { prompt, read, write, output } = count;
  if (tokens(prompt) === null || tokens(output) === null || tokens(read) === null ||
      (write !== null && tokens(write) === null)) return null;
  const hit = read!;
  if (hit + (write ?? 0) > prompt || (write === null && rates.write !== rates.input) ||
      ((write ?? 0) > 0 && rates.write === null)) return null;
  const written = write ?? 0;
  return ((prompt - hit - written) * rates.input + hit * rates.read +
    written * (rates.write ?? 0) + output * rates.output) / 1_000_000;
}

// This runs after Phase 5 has resolved mandatory restrictions.
export function preferStaying(stay: Estimate, change: Estimate, currentAllowed: boolean, mandatory: boolean) {
  return currentAllowed && !mandatory && stay.referenceUsd !== null && change.cold !== null &&
    stay.promptSource === "calibrated-byte-ratio" && stay.writeScenario === "priced" &&
    change.writeScenario === "priced" && change.cold > stay.referenceUsd;
}

export function observedUsage(provider: string, raw: Record<string, unknown>, cost: {
  total: number; totalFromProvider?: boolean;
}): Observed | null {
  const get = (key: string) => tokens(raw[key]);
  const billedUsd = cost.totalFromProvider === true && money(cost.total) ? cost.total : null;
  let prompt: number | null, read: number | null, write: number | null, output: number | null;
  if (provider === "google") {
    const candidates = get("candidatesTokenCount");
    const total = get("totalTokenCount");
    prompt = get("promptTokenCount");
    read = get("cachedContentTokenCount");
    write = null;
    const thoughts = get("thoughtsTokenCount");
    const toolUse = get("toolUsePromptTokenCount") ?? 0;
    output = candidates === null ? null : thoughts !== null ? candidates + thoughts :
      total !== null && prompt !== null && total === prompt + candidates + toolUse ? candidates : null;
    // Additional prompt categories have no cache bucket mapping in this profile.
    if (toolUse > 0) return null;
  } else if (provider === "openrouter" || provider === "nvidia") {
    const details = raw.prompt_tokens_details as Record<string, unknown> | undefined;
    prompt = get("prompt_tokens");
    output = get("completion_tokens"); // Already includes reasoning.
    read = tokens(details?.cached_tokens) ?? get("prompt_cache_hit_tokens") ?? get("cached_tokens");
    write = tokens(details?.cache_write_tokens);
  } else return null;
  if (prompt === null || output === null || (read ?? 0) + (write ?? 0) > prompt) return null;
  return { prompt, read, write, output, billedUsd };
}
