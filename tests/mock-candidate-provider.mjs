import assert from "node:assert/strict";
import { kimi, lightning, nvidiaDefaultPayload } from "../extensions/routing/providers.ts";

let call = 0;
globalThis.fetch = async (url, init) => {
  const endpoint = url instanceof Request ? url.url : String(url);
  const google = process.env.ROUTED_VALIDATION_TARGET === "google-flash-lite";
  const model = google ? "gemini-3.1-flash-lite" : process.env.ROUTED_VALIDATION_TARGET === "nvidia-lightning" ? lightning : kimi;
  if (!google) assert.equal(endpoint, "https://integrate.api.nvidia.com/v1/chat/completions");
  else assert(endpoint.startsWith("https://generativelanguage.googleapis.com/v1beta/") && endpoint.includes(model));
  const request = JSON.parse(init?.body ?? await url.clone().text());
  if (google) assert.equal(request.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
  else {
    assert.equal(request.model, model);
    assert(nvidiaDefaultPayload(request));
    assert.equal(request.max_tokens, 8192);
    const headers = new Headers(init?.headers ?? url.headers);
    assert.equal(headers.get("authorization"), "Bearer offline-placeholder-not-a-key");
  }
  const wire = JSON.stringify(request);
  const coding = wire.includes("Repair totalCents");
  if (model === lightning && coding) {
    assert.deepEqual((request.tools ?? []).map((tool) => tool.function.name).sort(), ["edit", "read", "write"]);
    assert(wire.includes("use write to replace"));
  }
  let name, args;
  call++;
  if (call === 1) [name, args] = ["read", { path: "input.json" }];
  else if (call === 2 && coding) [name, args] = ["write", { path: "invoice.mjs", content:
    "export function totalCents(rows) { return rows.reduce((sum, {unitCents,quantity}) => { if (!Number.isInteger(unitCents) || unitCents < 0 || !Number.isInteger(quantity) || quantity < 0) throw new RangeError(); return sum + unitCents * quantity; }, 0); }\n" }];
  else if (call === (coding ? 3 : 2)) {
    const nonce = /[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}/i.exec(wire)?.[0];
    assert(nonce, "The tool roundtrip must deliver the fixture nonce");
    [name, args] = ["write", { path: "result.json", content: JSON.stringify({ nonce, totalCents: 573 }) }];
  }
  if (google) {
    const chunk = { modelVersion: model, candidates: [{ finishReason: "STOP",
      content: { role: "model", parts: [name ? { functionCall: { name, args } } : { text: "VALIDATION_DONE" }] } }],
    usageMetadata: { promptTokenCount: 34_000, candidatesTokenCount: 21, thoughtsTokenCount: 3, totalTokenCount: 34_024 } };
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
  }
  const chunk = { id: "nim-offline", model, choices: [{ index: 0, finish_reason: name ? "tool_calls" : "stop",
    delta: name ? { tool_calls: [{ index: 0, id: `tool_${call}`, type: "function",
      function: { name, arguments: JSON.stringify(args) } }] } : { content: "VALIDATION_DONE" },
  }], usage: { prompt_tokens: 34_000, completion_tokens: 24, total_tokens: 34_024 } };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { "content-type": "text/event-stream" },
  });
};
