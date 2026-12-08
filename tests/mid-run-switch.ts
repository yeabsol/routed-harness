import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { captureCalls, models, switchModel } from "../extensions/foundation.ts";

// Test driver only: one deterministic switch, no routing engine or policy claims.
export default function (pi: ExtensionAPI) {
  const trace = process.env.ROUTED_TRACE;
  if (!trace) throw new Error("ROUTED_TRACE is required");
  const write = captureCalls(pi, trace);
  let completed = 0;
  pi.on("turn_end", async (event, ctx) => {
    completed++;
    if (completed !== 1 || event.outcome !== "completed" || event.message.role !== "assistant"
      || event.message.stopReason !== "stop") return;
    try {
      const next = await switchModel(pi, ctx, models.second, "medium");
      write({ type: "switch_applied", afterCall: completed, next });
      // A completed assistant response alone is not runnable context in Pi 1.8.0.
      // Queue one native follow-up; Pi preserves the session and assembles context.
      pi.sendUserMessage("Continue the two-response test using the original instructions and nonce.", {
        deliverAs: "followUp",
      });
    } catch {
      // Avoid writing arbitrary error text that might contain credential material.
      write({ type: "switch_failed", afterCall: completed });
      ctx.abort();
    }
  });
}
