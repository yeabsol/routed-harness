import { modelKey, type Effort, type Model, type Recommendation, type Tier } from "./policy.ts";

export type EngineFacts = {
  models: readonly Model[]; failedTest: boolean; commandFailures: number;
  commandThreshold: number; slowResponse: boolean;
};
export type Engine = (facts: EngineFacts) => Recommendation;

function recommend(facts: EngineFacts, tier: Tier, effort: Effort, confidence: number): Recommendation {
  const models = facts.models.filter((model) => model.tier === tier).map(modelKey).sort();
  return { model: models[0] ?? "", effort, confidence };
}

export const rules: Engine = (facts) => {
  if (facts.failedTest) return recommend(facts, 2, "high", 90);
  if (facts.commandFailures >= facts.commandThreshold) return recommend(facts, 2, "high", 80);
  return recommend(facts, 1, "medium", 60);
};

export const weighted: Engine = (facts) => {
  const score = Math.min(100, (facts.failedTest ? 70 : 0) +
    Math.min(60, facts.commandFailures * 30) + (facts.slowResponse ? 15 : 0));
  const distance = Math.min(Math.abs(score - 50), Math.abs(score - 70));
  return recommend(facts, score < 50 ? 1 : 2, score < 70 ? "medium" : "high",
    Math.min(100, 50 + distance));
};
