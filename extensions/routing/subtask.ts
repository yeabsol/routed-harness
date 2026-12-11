import { createHash } from "node:crypto";
import { constants, closeSync, fstatSync, mkdirSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionFactory, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { checkPath, inside } from "./scope.ts";

export const childLimits = { calls: 3, outputTokens: 1024, wallMs: 45_000 };
const artifactBytes = 32 * 1024;
const pathPattern = /^(?!.*(?:^|\/)(?:\.{1,2}|\.git)(?:\/|$))[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/i;
export const artifactPath = (value: unknown): value is string => typeof value === "string" &&
  value.length <= 200 && pathPattern.test(value);

export const specification = Type.Object({
  goal: Type.String({ minLength: 1, maxLength: 1500 }),
  facts: Type.String({ maxLength: 3000 }),
  constraints: Type.String({ maxLength: 1500 }),
  acceptance: Type.String({ minLength: 1, maxLength: 1500 }),
  artifacts: Type.Array(Type.String({ maxLength: 200 }), { maxItems: 8, uniqueItems: true }),
}, { additionalProperties: false });

type Spec = { goal: string; facts: string; constraints: string; acceptance: string; artifacts: string[] };

function copyApprovedFile(source: string, target: string, remaining: number) {
  const fd = openSync(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > remaining) throw new Error("artifact-limit");
    const data = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < data.length) {
      const length = readSync(fd, data, offset, data.length - offset, null);
      if (!length) break;
      offset += length;
    }
    if (offset !== stat.size || data.subarray(0, offset).includes(0)) throw new Error("artifact-changed-or-binary");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data.subarray(0, offset));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, { flag: "wx", mode: 0o400 });
    return offset;
  } finally { closeSync(fd); }
}

export async function runSubtask(spec: Spec, options: {
  source: string; allowed: ReadonlySet<string>; paths: readonly string[]; routine: boolean;
  model: NonNullable<ExtensionContext["model"]>; factory: (cwd: string, signal: AbortSignal) => ExtensionFactory;
  onStart: (data: { sessionId: string; specHash: string; specBytes: number; artifacts: string[] }) => void;
  signal?: AbortSignal;
}) {
  const prompt = `Review this bounded subtask. Use only the listed artifact copies. Give concise findings and proposed changes.\n${JSON.stringify(spec)}`;
  if (Buffer.byteLength(prompt) > 12_000 || !spec.goal.trim() || !spec.acceptance.trim() ||
      new Set(spec.artifacts).size !== spec.artifacts.length || !spec.artifacts.every((path) =>
        artifactPath(path) && options.allowed.has(path) && checkPath(options.source, path, options.paths, options.routine)))
    return { status: "refused", sessionId: null, finding: "", diagnostic: "invalid-spec-or-artifact" };
  const directory = mkdtempSync(resolve(tmpdir(), "routed-child-"));
  let session: Awaited<ReturnType<typeof createAgentSession>>["session"] | undefined;
  let sessionId: string | null = null;
  let diagnostic = "";
  const deadline = AbortSignal.timeout(childLimits.wallMs);
  const signal = options.signal ? AbortSignal.any([deadline, options.signal]) : deadline;
  const stop = () => { void session?.abort().catch(() => {}); };
  try {
    signal.throwIfAborted();
    if (inside(options.source, directory)) throw new Error("child-export-inside-parent");
    const cwd = resolve(directory, "artifacts");
    const agentDir = resolve(directory, "agent");
    mkdirSync(cwd);
    let remaining = artifactBytes;
    for (const path of spec.artifacts) remaining -= copyApprovedFile(resolve(options.source, path), resolve(cwd, path), remaining);
    const settingsManager = SettingsManager.inMemory({
      retry: { enabled: false }, provider: { maxRetries: 0 }, cacheWarming: "off", compaction: { enabled: false },
    });
    const loader = new DefaultResourceLoader({ cwd, agentDir, settingsManager, noExtensions: true, noSkills: true,
      noPromptTemplates: true, noThemes: true, noContextFiles: true, disabledBuiltinExtensions: ["mcp"],
      extensionFactories: [options.factory(cwd, signal)] });
    await loader.reload();
    const result = await createAgentSession({ cwd, agentDir, resourceLoader: loader, settingsManager,
      sessionManager: SessionManager.inMemory(cwd), model: options.model, tools: ["read"] });
    session = result.session;
    sessionId = session.sessionManager.getSessionId();
    await session.bindExtensions({ mode: "print", onError: (error) => {
      diagnostic ||= /^Routing blocked: [a-z0-9-]+$/.test(error.error) ? error.error : "child-extension-error";
    } });
    options.onStart({ sessionId, specHash: createHash("sha256").update(prompt).digest("hex"),
      specBytes: Buffer.byteLength(prompt), artifacts: spec.artifacts });
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    await session.prompt(prompt);
    await session.waitForIdle();
    signal.throwIfAborted();
    const last = session.agent.state.messages.findLast((message) => message.role === "assistant");
    const finding = last?.role === "assistant" && last.stopReason === "stop" ?
      last.content.filter((part) => part.type === "text").map((part) => part.text).join("\n").slice(0, 6000) : "";
    return { status: finding && !diagnostic ? "completed" : "blocked", sessionId, finding,
      diagnostic: diagnostic || (finding ? "" : "no-completed-answer") };
  } catch (error) {
    if (!diagnostic && error instanceof Error && /^Routing blocked: [a-z0-9-]+$/.test(error.message))
      diagnostic = error.message;
    return { status: signal.aborted ? "aborted" : "blocked", sessionId, finding: "",
      diagnostic: signal.aborted ? "child-aborted" : diagnostic || "child-execution-refused" };
  } finally {
    signal.removeEventListener("abort", stop);
    session?.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
}
