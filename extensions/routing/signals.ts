import type { Policy, Tier } from "./policy.ts";

export class TaskSignals {
  readonly commands: boolean[] = [];
  readonly failedTests = new Set<string>();
  requiredTier: Tier = 1;
  cooldown = 0;
  cleanTurns = 0;
  private failedThisTurn = false;
  private failedFileThisTurn = false;
  private readonly fileTurns: boolean[] = [];
  private readonly approvedFiles = new Map<string, string>();
  private readonly usedFiles = new Set<string>();
  private fileFloor = false;

  constructor(privatePolicy: Policy) { this.policy = privatePolicy; }
  private readonly policy: Policy;

  get commandFailures() {
    return this.commands.filter(Boolean).length;
  }

  get mayStepDown() {
    return this.cleanTurns >= this.policy.stepDown.cleanTurns && !this.failedTests.size;
  }

  outcome(id: string, kind: "command" | "test", exitCode: number | null) {
    if (exitCode === null) {
      this.failedThisTurn = true;
      return;
    }
    const failed = exitCode !== 0;
    this.failedThisTurn ||= failed;
    if (kind === "test") {
      if (failed) this.failedTests.add(id);
      else this.failedTests.delete(id);
      if (failed) this.requiredTier = 2;
    } else {
      this.commands.push(failed);
      if (this.commands.length > this.policy.stepUp.commandWindow) this.commands.shift();
      if (this.commandFailures >= this.policy.stepUp.failedCommands) this.requiredTier = 2;
    }
  }

  approveFile(id: string, tool: string) {
    if (!this.policy.fileErrors || !id || this.usedFiles.has(id)) return;
    this.usedFiles.add(id);
    this.approvedFiles.set(id, tool);
  }

  fileResult(id: string, tool: string, isError: boolean) {
    if (this.approvedFiles.get(id) !== tool) return;
    this.approvedFiles.delete(id);
    this.failedFileThisTurn ||= isError;
  }

  get fileSignal() {
    return { failedTurns: this.fileTurns.filter(Boolean).length, completedTurns: this.fileTurns.length,
      floorActive: this.fileFloor };
  }

  completeTurn(success: boolean) {
    this.approvedFiles.clear();
    const rule = this.policy.fileErrors;
    if (success && rule) {
      this.fileTurns.push(this.failedFileThisTurn);
      if (this.fileTurns.length > rule.window) this.fileTurns.shift();
      this.failedThisTurn ||= this.failedFileThisTurn;
      if (this.fileSignal.failedTurns >= rule.failedTurns) this.fileFloor = true;
    }
    this.failedFileThisTurn = false;
    this.cleanTurns = success && !this.failedThisTurn ? this.cleanTurns + 1 : 0;
    this.failedThisTurn = false;
    if (this.cleanTurns >= this.policy.stepDown.cleanTurns) this.fileFloor = false;
    if (success && this.cooldown > 0) this.cooldown--;
  }

  switched(previousTier: Tier | undefined, nextTier: Tier) {
    this.cooldown = this.policy.cooldownTurns;
    this.cleanTurns = 0;
    if (previousTier !== nextTier) this.fileTurns.length = 0;
    if (previousTier === 1 && nextTier === 2) this.commands.length = 0;
    if (nextTier === 1) {
      this.requiredTier = 1;
      this.commands.length = 0;
    }
  }
}
