export type Effort = "low" | "medium" | "high";
export type Tier = 1 | 2;
export type Model = {
  provider: string; id: string; tier: Tier; efforts: Effort[];
  availability: "validated" | "provisional"; route: "free" | "paid";
};
export type Policy = {
  version: 1 | 2; fileErrors?: { failedTurns: number; window: number; effort: Effort }; models: Model[]; taskCeilingUsd: 0; latencyTargetMs: number;
  sensitivePaths: string[]; sensitiveFloor: 2;
  stepUp: { failedTests: 1; failedCommands: number; commandWindow: number };
  stepDown: { cleanTurns: number }; cooldownTurns: number;
};
export type Selection = { model: string; effort: Effort };
export type Recommendation = Selection & { confidence: number };
export type Facts = {
  scope: "routine" | "sensitive" | "unknown"; current?: Selection; active: boolean;
  cooldown: number; requiredTier: Tier; mayStepDown: boolean;
  available: ReadonlySet<string>; free: ReadonlySet<string>; spendViolation: boolean;
  requiredEffort?: Effort; latencyMs?: ReadonlyMap<string, number>;
};
export type Decision = ({ action: "stay" | "switch"; rule: string } & Selection) |
  { action: "block"; rule: string };
export const modelKey = ({ provider, id }: Pick<Model, "provider" | "id">) => `${provider}/${id}`;
const isInteger = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;

export function parsePolicy(json: string): Policy {
  const policy = JSON.parse(json) as Policy;
  const files = policy?.fileErrors;
  const validVersion = policy?.version === 1 ? files === undefined :
    policy?.version === 2 && !!files && isInteger(files.failedTurns) && isInteger(files.window) &&
      files.failedTurns <= files.window && files.effort === "high";
  if (!validVersion || policy.taskCeilingUsd !== 0 || policy.sensitiveFloor !== 2 ||
      !isInteger(policy.latencyTargetMs) || !isInteger(policy.cooldownTurns) ||
      !isInteger(policy.stepDown?.cleanTurns) || policy.stepUp?.failedTests !== 1 ||
      !isInteger(policy.stepUp.failedCommands) || !isInteger(policy.stepUp.commandWindow) ||
      policy.stepUp.failedCommands > policy.stepUp.commandWindow ||
      !Array.isArray(policy.sensitivePaths) || policy.sensitivePaths.length === 0 ||
      !policy.sensitivePaths.every((x) => typeof x === "string" &&
        /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(x)) ||
      !["payments", "auth"].every((x) => policy.sensitivePaths.includes(x)) ||
      !Array.isArray(policy.models) || policy.models.length === 0) {
    throw new Error("Invalid routing policy");
  }
  const ids = new Set<string>();
  for (const model of policy.models) {
    if (!model || typeof model.provider !== "string" || typeof model.id !== "string" ||
        !/^[a-z0-9-]+$/.test(model.provider) || !/^[a-z0-9][a-z0-9._:/-]*$/i.test(model.id) ||
        ![1, 2].includes(model.tier) || !["validated", "provisional"].includes(model.availability) ||
        !["free", "paid"].includes(model.route) || !Array.isArray(model.efforts) ||
        !model.efforts.length || !model.efforts.every((effort) => ["low", "medium", "high"].includes(effort)) ||
        ids.has(modelKey(model))) throw new Error("Invalid or duplicate policy model");
    ids.add(modelKey(model));
  }
  return policy;
}

export function mandatoryFloor(policy: Policy, facts: Facts): Tier {
  if (facts.scope !== "routine") return policy.sensitiveFloor;
  const current = policy.models.find((model) => modelKey(model) === facts.current?.model);
  return current?.tier === 2 && !facts.mayStepDown ? 2 : facts.requiredTier;
}

function eligible(model: Model, facts: Facts, floor: Tier) {
  const key = modelKey(model);
  return model.tier >= floor && model.availability === "validated" && model.route === "free" &&
    facts.available.has(key) && facts.free.has(key);
}

export function mayDispatch(policy: Policy, facts: Facts, selection: Selection) {
  const model = policy.models.find((entry) => modelKey(entry) === selection.model);
  return !facts.spendViolation && !!model && eligible(model, facts, mandatoryFloor(policy, facts)) &&
    model.efforts.includes(selection.effort) && (!facts.requiredEffort || selection.effort === facts.requiredEffort);
}

export function decide(policy: Policy, facts: Facts, recommendation: Recommendation): Decision {
  if (facts.spendViolation) return { action: "block", rule: "zero-spend" };
  const floor = mandatoryFloor(policy, facts);
  const current = facts.current;
  const stays = !!current && mayDispatch(policy, facts, current);
  if (facts.active || (facts.cooldown > 0 && stays)) {
    return stays ? { ...current, action: "stay", rule: "hold" } :
      { action: "block", rule: "active-ineligible" };
  }
  const currentTier = policy.models.find((model) => modelKey(model) === current?.model)?.tier;
  let candidates = policy.models.filter((model) => eligible(model, facts, floor) &&
    (!facts.requiredEffort || model.efforts.includes(facts.requiredEffort)));
  if (!candidates.length) return { action: "block", rule: "no-compliant-model" };
  if (facts.mayStepDown && currentTier === 2 && floor === 1 &&
      candidates.some((model) => model.tier === 1)) {
    candidates = candidates.filter((model) => model.tier === 1);
  }
  const meetsTarget = candidates.filter((model) =>
    (facts.latencyMs?.get(modelKey(model)) ?? Infinity) <= policy.latencyTargetMs);
  if (meetsTarget.length) candidates = meetsTarget;
  const recommended = candidates.find((model) => modelKey(model) === recommendation.model);
  const selected = recommended ?? (current && candidates.find((model) => modelKey(model) === current.model)) ??
    candidates.slice().sort((a, b) => a.tier - b.tier || (modelKey(a) < modelKey(b) ? -1 : 1))[0];
  const effort = facts.requiredEffort ?? (recommended && selected.efforts.includes(recommendation.effort) ? recommendation.effort :
    current?.model === modelKey(selected) && selected.efforts.includes(current.effort) ? current.effort :
    selected.efforts[0]);
  const model = modelKey(selected);
  return { model, effort, action: current?.model === model && current.effort === effort ? "stay" : "switch",
    rule: recommended ? "eligible-recommendation" : "policy-selection" };
}
