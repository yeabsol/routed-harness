import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const stock = "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent";
const [patched, original = stock] = process.argv.slice(2);
assert(patched && patched !== original, "Pass an isolated patched Pi package root");

const adapter = (root, file) =>
  import(pathToFileURL(join(root, "node_modules/@earendil-works/pi-ai/dist/api", file)));
const [{ convertMessages }, nativeGoogle, { convertMessages: originalGoogle }, nativeOpenAI, originalOpenAI] =
  await Promise.all([
    adapter(patched, "google-shared.js"),
    adapter(patched, "google-generative-ai.js"),
    adapter(original, "google-shared.js"),
    adapter(patched, "openai-completions.js"),
    adapter(original, "openai-completions.js"),
  ]);

const literal = "skip_thought_signature_validator";
const google = {
  id: "gemini-3.1-flash-lite",
  name: "Gemini 3.1 Flash-Lite",
  provider: "google",
  api: "google-generative-ai",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  reasoning: true,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 65536,
  maxTokens: 1024,
};
const lightning = {
  ...google,
  id: "nvidia/nemotron-3.5-lightning-30b-a3b",
  name: "Lightning",
  provider: "nvidia",
  api: "openai-completions",
  baseUrl: "https://integrate.api.nvidia.com/v1",
};
const display = (text) => ({ type: "text", text });
const user = (text = "Run the approved check") => ({ role: "user", content: [display(text)], timestamp: 0 });
const call = (id, name = "routing_check", thoughtSignature) => ({
  type: "toolCall", id, name, arguments: { id: "fixture" },
  ...(thoughtSignature === undefined ? {} : { thoughtSignature }),
});
const turn = (model, ...content) => ({
  role: "assistant", api: model.api, provider: model.provider, model: model.id,
  timestamp: 0, stopReason: "toolUse", content,
});
const result = ({ id, name }, text = "synthetic-result", isError = false) => ({
  role: "toolResult", toolCallId: id, toolName: name, content: [display(text)], timestamp: 0, isError,
});
const allParts = (contents) => contents.flatMap(({ parts }) => parts);
const withoutCompatibilityMarks = (contents) => contents.map((entry) => ({
  ...entry,
  parts: entry.parts.map((part) => {
    if (part.thoughtSignature !== literal) return part;
    const { thoughtSignature: removed, ...native } = part;
    return native;
  }),
}));
const markedCallIds = (contents) => allParts(contents)
  .filter((part) => part.thoughtSignature === literal)
  .map((part) => part.functionCall?.id);
function checkConversion(messages, expectedMarks) {
  const baselineMessages = structuredClone(messages);
  const converted = convertMessages(google, { messages });
  const unchanged = originalGoogle(google, { messages: baselineMessages });
  assert.deepEqual(messages, baselineMessages, "Stored transcript was modified");
  assert.deepEqual(markedCallIds(converted), expectedMarks);
  assert.deepEqual(withoutCompatibilityMarks(converted), unchanged,
    "Provider conversion changed more than the compatibility field");
  return converted;
}

const first = call("single");
const single = [
  user(),
  turn(lightning, { type: "thinking", thinking: "foreign private reasoning", thinkingSignature: "YWJjZA==" }, first),
  result(first, "synthetic-exit-seven", true),
];
const singleWire = checkConversion(single, ["single"]);
assert.deepEqual(allParts(singleWire).slice(-2), [
  { functionCall: { name: first.name, id: first.id, args: first.arguments }, thoughtSignature: literal },
  { functionResponse: { name: first.name, id: first.id, response: { error: "synthetic-exit-seven" } } },
]);
assert(!JSON.stringify(singleWire).includes("foreign private reasoning"));

const second = call("sequential-2");
checkConversion([...single, turn(lightning, second), result(second)], ["single", "sequential-2"]);

const parallelA = call("parallel-a", "read");
const parallelB = call("parallel-b", "edit");
const parallelWire = checkConversion([
  user(), turn(lightning, parallelA, parallelB), result(parallelA), result(parallelB),
], ["parallel-a"]);
assert.deepEqual(allParts(parallelWire).filter((part) => part.functionResponse).map((part) => part.functionResponse.id),
  [parallelA.id, parallelB.id]);

const signature = Buffer.from("opaque native fixture").toString("base64");
const googleFirst = call("native-google", "read", signature);
const googleUnsignedParallel = call("native-parallel", "edit");
const native = [
  user(),
  turn(google, { type: "thinking", thinking: "", thinkingSignature: signature },
    googleFirst, googleUnsignedParallel, { type: "text", text: "", textSignature: signature }),
  result(googleFirst), result(googleUnsignedParallel),
];
const nativeWire = checkConversion(native, []);
assert.equal(allParts(nativeWire).find((part) => part.functionCall?.id === "native-google").thoughtSignature, signature);
assert.equal(allParts(nativeWire).find((part) => part.functionCall?.id === "native-parallel").thoughtSignature, undefined);

const third = call("after-google");
checkConversion([...single, turn(google, googleFirst), result(googleFirst), turn(lightning, third), result(third)],
  ["single", "after-google"]);
checkConversion([...single, { ...turn(google, display("first turn complete")), stopReason: "stop" },
  user("Run the new approved check"), turn(lightning, third), result(third)], ["after-google"]);

const textOnly = [user("Text only"), { ...turn(lightning, display("Understood")), stopReason: "stop" }];
checkConversion(textOnly, []);
const unrelated = { ...lightning, id: "unrelated" };
checkConversion([user(), turn(unrelated, first), result(first)], []);
const unsupportedGoogle = { ...google, id: "gemini-3.5-flash-lite" };
assert.deepEqual(convertMessages(unsupportedGoogle, { messages: single }),
  originalGoogle(unsupportedGoogle, { messages: single }));
assert.deepEqual(nativeOpenAI.convertMessages(lightning, { messages: native }, {}),
  originalOpenAI.convertMessages(lightning, { messages: native }, {}));

const collisionA = call("call:a");
const collisionB = call("call_a");
const invalid = [
  [user(), turn(lightning, first)],
  [user(), turn(lightning, call(first.id, first.name, literal)), result(first)],
  [user(), turn(lightning, first), result({ ...first, name: "forged-name" })],
  [user(), turn(lightning, first), result(first), result(first)],
  [user(), turn(lightning, first, first), result(first), result(first)],
  [user(), turn(lightning, collisionA, collisionB), result(collisionA), result(collisionB)],
  [user(), turn(lightning, first, second), result(first), result(third)],
  [user(), turn(lightning, first), result(first), turn(google, call(first.id, "edit", signature)), result(first)],
];
for (const messages of invalid) {
  assert.throws(() => convertMessages(google, { messages }), /tool|history|pair|compat/i);
}

let transports = 0;
const fetch = async (input, init) => {
  transports++;
  const url = input instanceof Request ? input.url : String(input);
  assert.match(url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.1-flash-lite:streamGenerateContent/);
  const payload = JSON.parse(init?.body ?? await input.clone().text());
  assert.deepEqual(payload.contents, singleWire);
  const chunk = { modelVersion: google.id, candidates: [{ finishReason: "STOP", content: {
    role: "model", parts: [{ text: "synthetic fixture" }],
  } }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
};
const options = { apiKey: "offline-placeholder-not-a-key", maxRetries: 0, fetch };
const done = await nativeGoogle.stream(google, { messages: single }, options).result();
assert.equal(done.stopReason, "stop", done.errorMessage);
assert.equal(transports, 1);
const blocked = await nativeGoogle.stream(google, { messages: invalid[0] }, options).result();
assert.equal(blocked.stopReason, "error");
assert.equal(transports, 1, "Ambiguous history reached transport");
console.log("PASS patched Google wire history for single, sequential, parallel and repeated switches; native signatures preserved, malformed pairing blocked, and non-Google conversion unchanged");
