import type { Observed } from "./economics.ts";
import { flashLite } from "./providers.ts";
import { maxQuotaWaitMs, QuotaLedger, type Reservation } from "./quota.ts";
import { setTimeout as delay } from "node:timers/promises";

const limits = {
  google: { minute: 5, day: 20, input: 250_000 },
  openrouter: { minute: 20, day: 50, input: Infinity },
  nvidia: { minute: 40, day: 0, input: Infinity },
} as const;

type Usage = { sessionId: string; requestId: number; provider: string; model: string; observed: Observed | null;
  billedUsd: number | null; referenceUsd: number | null };

export class TrialBudget {
  spendViolation = false;
  private readonly calls = new Map<string, Usage>();
  private attempts = 0;
  private readonly callLimit: number;
  private readonly nvidia?: { minute: number; day: number };
  private readonly googleDailyResetUtcHour?: number;
  private readonly ledger: QuotaLedger;
  private readonly pace: boolean;

  constructor(callLimit = Infinity, nvidia?: { minute: number; day: number },
    ledger = new QuotaLedger(), pace = false, googleDailyResetUtcHour?: number) {
    if (callLimit !== Infinity && (!Number.isSafeInteger(callLimit) || callLimit < 1))
      throw new Error("Invalid trial request limit");
    this.callLimit = callLimit;
    if (nvidia && (!Number.isSafeInteger(nvidia.minute) || nvidia.minute < 1 || nvidia.minute > 40 ||
        !Number.isSafeInteger(nvidia.day) || nvidia.day < 1)) throw new Error("Invalid NVIDIA dispatch ceilings");
    this.nvidia = nvidia;
    this.ledger = ledger;
    this.pace = pace;
    this.googleDailyResetUtcHour = googleDailyResetUtcHour;
  }

  beginTask() {
    this.spendViolation = false;
    this.calls.clear();
    this.attempts = 0;
  }

  reserve(provider: string, estimatedPrompt: number, now: number, model: string) {
    if (this.spendViolation) return { reason: "zero-spend" } as const;
    if (this.attempts >= this.callLimit) return { reason: "trial-request-cap" } as const;
    if (!Object.hasOwn(limits, provider)) return { reason: "quota-provider-unsupported" } as const;
    const name = provider as keyof typeof limits;
    const limit = name === "google" && model === flashLite ? { minute: 15, day: 500, input: 200_000, dailyResetUtcHour: this.googleDailyResetUtcHour } :
      name === "nvidia" && this.nvidia ? { ...limits.nvidia, ...this.nvidia } : limits[name];
    // Allow headroom above the context estimate until the provider reports usage.
    const input = name === "google" ? Math.ceil(estimatedPrompt * 1.2) + 1024 : 0;
    const reservation = this.ledger.reserve(name, input, limit, now);
    if ("id" in reservation) this.attempts++;
    return reservation;
  }

  async acquire(provider: string, estimate: number, model: string,
    onWait: (waitMs: number) => void, active: () => boolean, signal?: AbortSignal) {
    const deadline = Date.now() + maxQuotaWaitMs;
    for (let waits = 0; ; waits++) {
      if (signal?.aborted || !active()) return { reason: "dispatch-policy" } as const;
      const now = Date.now();
      const result = this.reserve(provider, estimate, now, model);
      if ("id" in result || !("waitMs" in result) || !result.waitMs || !this.pace || waits >= 2 ||
          now + result.waitMs > deadline) return result;
      onWait(result.waitMs);
      await delay(result.waitMs, undefined, { signal });
    }
  }

  throttle(provider: string, kind: "minute" | "daily" | "unknown", ms: number | null) {
    this.ledger.throttle(provider, kind, ms, Date.now(), provider === "google" ? this.googleDailyResetUtcHour : undefined);
  }

  record(entry: Usage, reservation: Reservation) {
    const key = `${entry.sessionId}:${entry.requestId}`;
    if (this.calls.has(key)) return;
    this.calls.set(key, entry);
    if (entry.billedUsd !== null && entry.billedUsd > 0) this.spendViolation = true;
    if (entry.observed && reservation.input) this.ledger.reconcile(reservation, entry.observed.prompt, Date.now());
  }

  records(sessionId?: string) {
    return [...this.calls.values()].filter((entry) => !sessionId || entry.sessionId === sessionId);
  }

  summary(sessionId?: string) {
    const records = this.records(sessionId);
    const sum = (read: (entry: Usage) => number | null) => {
      let known = 0, missing = 0;
      for (const entry of records) {
        const value = read(entry);
        if (value === null) missing++;
        else known += value;
      }
      return { known, missing, total: missing ? null : known };
    };
    return { calls: records.length, prompt: sum((entry) => entry.observed?.prompt ?? null),
      output: sum((entry) => entry.observed?.output ?? null),
      cacheRead: sum((entry) => entry.observed?.read ?? null), cacheWrite: sum((entry) => entry.observed?.write ?? null),
      billedUsd: sum((entry) => entry.billedUsd), referenceUsd: sum((entry) => entry.referenceUsd) };
  }
}
