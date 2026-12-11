import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const [resultPath, routingPath, outputPath] = process.argv.slice(2);
assert(resultPath && routingPath && outputPath, "Expected Harbor trial result.json, routing JSONL and destination");
const result = JSON.parse(readFileSync(resultPath, "utf8"));
assert(typeof result.id === "string" && typeof result.task_name === "string" &&
  typeof result.trial_name === "string", "Expected a Harbor 0.28.0 trial result");
const records = readFileSync(routingPath, "utf8").trim().split(/\r?\n/).map(JSON.parse);
const outcome = records.findLast((row) => row.type === "agent_outcome");
assert(outcome?.sessionId && records.every((row) => row.sessionId === outcome.sessionId), "Expected one routed parent session");
const rewards = result.verifier_result?.rewards;
assert(rewards == null || (!Array.isArray(rewards) && typeof rewards === "object" &&
  Object.values(rewards).every((value) => typeof value === "number" && Number.isFinite(value))));
const linked = { type: "verifier_outcome", sessionId: outcome.sessionId, mode: outcome.mode, trialId: result.id,
  trialName: result.trial_name, taskId: result.task_name, rewards: rewards ?? null,
  rewardValid: typeof result.reward_valid === "boolean" ? result.reward_valid : null };
writeFileSync(outputPath, [...records, linked].map((value) => JSON.stringify(value)).join("\n") + "\n",
  { flag: "wx", mode: 0o600 });
