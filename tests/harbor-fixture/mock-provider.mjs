import assert from "node:assert/strict";

let calls = 0;
globalThis.fetch = async (url, init) => {
  const destination = url instanceof Request ? url.url : String(url);
  const wire = JSON.parse(init?.body ?? await url.clone().text());
  const google = destination.startsWith("https://generativelanguage.googleapis.com/");
  assert(google || destination.startsWith("https://openrouter.ai/api/v1/"));
  const names = google ? wire.tools.flatMap((entry) => entry.functionDeclarations.map((tool) => tool.name)) :
    wire.tools.map((tool) => tool.function.name);
  const payload = JSON.stringify(wire);
  const child = !payload.includes("one-word color");
  const selectable = names.includes("route_subtask");
  const wrote = google ? wire.contents.some((message) =>
    message.parts.some((part) => part.functionCall?.name === "write")) :
    wire.messages.some((message) => message.tool_calls?.some((call) => call.function.name === "write"));
  let name, args, text;
  if (++calls > 5) throw new Error("Unexpected fixture continuation");
  if (child) {
    assert.deepEqual(names, ["read"]);
    if (payload.includes("blue")) text = "The approved reference says blue.";
    else [name, args] = ["read", { path: "reference.txt" }];
  } else if (selectable && !payload.includes("The approved reference says blue.")) {
    [name, args] = ["route_subtask", { goal: "Find the fixture color", facts: "Read the approved file",
      constraints: "Read only", acceptance: "Return one color", artifacts: ["reference.txt"] }];
  } else if (!selectable && !payload.includes("blue")) {
    [name, args] = ["read", { path: "reference.txt" }];
  } else if (!wrote) {
    [name, args] = ["write", { path: "answer.txt", content: "blue\n" }];
  } else text = "Fixture complete";

  if (google) {
    assert.equal(wire.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
    const chunk = { modelVersion: "gemini-4-hydrogen", candidates: [{ finishReason: "STOP",
      content: { role: "model", parts: [name ? { functionCall: { name, args } } : { text }] } }],
    usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 4, totalTokenCount: 204 } };
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
  }
  if (!selectable && !child) assert.equal(wire.reasoning.effort, "high");
  assert.deepEqual(wire.provider.max_price, { prompt: 0, completion: 0, request: 0 });
  const chunk = { id: "harbor-fixture", model: wire.model, choices: [{ index: 0,
    delta: name ? { tool_calls: [{ index: 0, id: `call_${calls}`, type: "function",
      function: { name, arguments: JSON.stringify(args) } }] } : { content: text },
    finish_reason: name ? "tool_calls" : "stop",
  }], usage: { prompt_tokens: 200, completion_tokens: 4, total_tokens: 204, cost: 0, is_byok: false,
    prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } } };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { "content-type": "text/event-stream" },
  });
};
