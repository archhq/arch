import type { Facts, GateResult, Violation } from "@arch/schema";
import type { RunCommand } from "../exec/run-command.ts";
import { assembleGate } from "./assemble-gate.ts";
import {
  type CommandOutcome,
  type TaskScope,
  checkCommands,
  checkFiles,
  checkRegressions,
  checkScan,
  checkTaskRules,
} from "./gate-checks.ts";

export type ValidateCommand = { id: string; run: string; timeoutSec: number };

export type GatePorts = {
  /** Files the task changed in the worktree since it started, before arch writes anything of its own. */
  changedFiles(): Promise<string[]>;
  /** Scans the changed files and returns the facts of the whole worktree, or why it could not. */
  scan(): Promise<{ ok: true; facts: Facts } | { ok: false; error: string }>;
  /** The violations of the new spec on some facts. */
  violations(facts: Facts): Violation[];
  runCommand: RunCommand;
  cwd: string;
  signal?: AbortSignal;
  onStage?(stage: GateStage): void;
};

export type GateStage = "files" | "scan" | "rules" | "commands";

export type GateRun = {
  task: TaskScope;
  /** The violations before the task started. */
  before: readonly Violation[];
  commands: readonly ValidateCommand[];
};

export type GateOutcome = { result: GateResult; facts?: Facts };

/**
 * The gates after a task, cheapest first: the files it touched, a scan of them, the rules, and only if
 * those pass the project's own commands. A gate that fails stops the later ones; the fix role gets the first
 * thing that is wrong, not a wall of text.
 */
export const runGates = async (run: GateRun, ports: GatePorts): Promise<GateOutcome> => {
  ports.onStage?.("files");
  const files = checkFiles(run.task, await ports.changedFiles());
  if (!files.ok) return { result: assembleGate([files]) };

  ports.onStage?.("scan");
  const scanned = await ports.scan();
  const scan = checkScan(scanned);
  if (!scanned.ok) return { result: assembleGate([files, scan]) };

  ports.onStage?.("rules");
  const after = ports.violations(scanned.facts);
  const rules = checkTaskRules(run.task, after);
  const regressions = checkRegressions(run.before, after);
  if (!rules.ok || !regressions.ok) {
    return { result: assembleGate([files, scan, rules, regressions]), facts: scanned.facts };
  }

  ports.onStage?.("commands");
  const outcomes: CommandOutcome[] = [];
  for (const command of run.commands) {
    const result = await ports.runCommand(command.run, {
      cwd: ports.cwd,
      timeoutMs: command.timeoutSec * 1000,
      ...(ports.signal ? { signal: ports.signal } : {}),
    });
    outcomes.push({ id: command.id, run: command.run, ...result });
    if (ports.signal?.aborted) break;
  }
  const commands = checkCommands(outcomes);
  return {
    result: assembleGate([files, scan, rules, regressions, commands]),
    facts: scanned.facts,
  };
};
