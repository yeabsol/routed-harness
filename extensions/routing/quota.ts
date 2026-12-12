import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
export const maxQuotaWaitMs = 60_000;
export type Reservation = { id: string; provider: string; at: number; input: number };
export type QuotaLimits = { minute: number; day: number; input: number; dailyResetUtcHour?: number };
type Block = { kind: "minute" | "daily" | "unknown"; until: number };
type State = { version: 1; requests: Reservation[]; blocks: Record<string, Block> };
const empty = (): State => ({ version: 1, requests: [], blocks: {} });
const hourMs = 60 * minuteMs;

export function quotaDayStart(now: number, utcHour: number) {
  return Math.floor((now - utcHour * hourMs) / dayMs) * dayMs + utcHour * hourMs;
}

export class QuotaLedger {
  private state = empty();
  private readonly directory?: string;

  constructor(directory?: string) { this.directory = directory; }

  private transact<T>(now: number, update: (state: State) => T): T {
    const prune = (state: State) => {
      state.requests = state.requests.filter((row) => row.at > now - dayMs);
      for (const [key, block] of Object.entries(state.blocks)) if (block.until <= now) delete state.blocks[key];
      return update(state);
    };
    if (!this.directory) return prune(this.state);
    const lock = resolve(this.directory, "lock");
    const file = resolve(this.directory, "quota.json");
    mkdirSync(lock, { mode: 0o700 }); // Busy or abandoned lock fails closed.
    try {
      let state = empty();
      try { state = JSON.parse(readFileSync(file, "utf8")); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      if (state.version !== 1 || !Array.isArray(state.requests) || !state.blocks ||
          !state.requests.every((row) => typeof row.id === "string" && typeof row.provider === "string" &&
            Number.isSafeInteger(row.at) && row.at <= now && Number.isSafeInteger(row.input) && row.input >= 0) ||
          Object.values(state.blocks).some((block) => !["minute", "daily", "unknown"].includes(block.kind) ||
            !Number.isSafeInteger(block.until))) throw new Error("Invalid quota ledger");
      const result = prune(state);
      const temporary = resolve(lock, "next.json");
      writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
      renameSync(temporary, file);
      return result;
    } finally { rmdirSync(lock); }
  }

  reserve(provider: string, input: number, limits: QuotaLimits, now: number):
    Reservation | { reason: "provider-daily-quota" | "provider-quota-unknown" | "local-input-ceiling" | "provider-minute-quota" | "local-daily-ceiling" | "local-minute-ceiling"; waitMs?: number } {
    return this.transact(now, (state) => {
      const all = state.requests.filter((row) => row.provider === provider);
      const block = state.blocks[provider];
      if (block?.kind === "daily") return { reason: "provider-daily-quota" };
      const dayStart = limits.dailyResetUtcHour === undefined ? now - dayMs + 1 : quotaDayStart(now, limits.dailyResetUtcHour);
      const daily = all.filter((row) => row.at >= dayStart);
      if (block?.kind === "unknown") return { reason: "provider-quota-unknown" };
      if (daily.length >= limits.day) return { reason: "local-daily-ceiling" };
      if (input > limits.input) return { reason: "local-input-ceiling" };
      const window = all.filter((row) => row.at > now - minuteMs);
      let readyAt = block?.until ?? now;
      let total = window.reduce((sum, row) => sum + row.input, input);
      for (let i = 0; i < window.length && (window.length - i >= limits.minute || total > limits.input); i++) {
        readyAt = Math.max(readyAt, window[i].at + minuteMs);
        total -= window[i].input;
      }
      if (readyAt > now) return { reason: block ? "provider-minute-quota" : "local-minute-ceiling", waitMs: readyAt - now };
      const reservation = { id: randomUUID(), provider, at: now, input };
      state.requests.push(reservation);
      return reservation;
    });
  }

  reconcile(reservation: Reservation, actual: number, now: number) {
    if (!Number.isSafeInteger(actual) || actual < 0) throw new Error("Invalid reported input usage");
    this.transact(now, (state) => {
      const row = state.requests.find((item) => item.id === reservation.id);
      if (row) row.input = actual;
    });
  }

  throttle(provider: string, kind: Block["kind"], delay: number | null, now: number, dailyResetUtcHour?: number) {
    this.transact(now, (state) => {
      const floor = kind === "daily" ? (dailyResetUtcHour === undefined ? now : quotaDayStart(now, dailyResetUtcHour)) + dayMs :
        now + (kind === "unknown" ? minuteMs : 1000);
      const until = Math.max(floor, now + Math.min(dayMs, delay ?? minuteMs));
      const existing = state.blocks[provider];
      if (!existing || existing.until <= until) state.blocks[provider] = { kind, until };
    });
  }
}

export function retryDelay(headers: Record<string, string>, now: number) {
  const value = Object.entries(headers).find(([key]) => key.toLowerCase() === "retry-after")?.[1].trim();
  if (!value) return null;
  const ms = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.min(dayMs, Math.max(0, Math.ceil(ms))) : null;
}

// Some pinned native providers report a non-2xx status in their terminal
// error envelope without firing after_provider_response for that response.
export function isRateLimitError(message: string): boolean {
  if (/^429(?:\s|:|$)/.test(message)) return true;
  try {
    const payload = JSON.parse(message) as { status?: unknown; error?: { code?: unknown } } | null;
    return payload?.status === 429 || payload?.error?.code === 429;
  } catch { return false; }
}

export function quotaError(message: string, headerDelay: number | null) {
  const raw = /(?:"retryDelay"\s*:\s*"|retry in\s+)(\d+(?:\.\d+)?)s/gi;
  const ms = [...message.matchAll(raw)].reduce((max, match) => Math.max(max, Number(match[1]) * 1000), headerDelay ?? 0);
  const kind = /per(?:[ _-])*day|daily|\bRPD\b/i.test(message) ? "daily" :
    /per(?:[ _-])*minute|\b(?:TPM|RPM)\b/i.test(message) ? "minute" : "unknown";
  return { kind: kind as Block["kind"], delay: ms > 0 ? Math.min(dayMs, Math.ceil(ms)) : null };
}
