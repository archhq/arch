import type { GateCheck, PlanTask, Violation } from "@arch/schema";
import { matchesModulePath } from "@arch/spec";
import { outputTail } from "../exec/run-command.ts";

/** Files arch itself keeps: an agent changing them is never part of a task. */
export const PROTECTED_FILES = ["arch/spec.js", "arch/facts.json", "arch/arch.config.js"] as const;

export type TaskScope = Pick<PlanTask, "id" | "files" | "ruleIds">;

const MAX_DETAILS = 20;

const limited = (lines: readonly string[]): string[] =>
  lines.length > MAX_DETAILS
    ? [...lines.slice(0, MAX_DETAILS), `… and ${lines.length - MAX_DETAILS} more`]
    : [...lines];

const check = (
  id: GateCheck["id"],
  name: string,
  ok: boolean,
  summary: string,
  details: readonly string[] = [],
): GateCheck => ({ id, name, ok, summary, details: limited(details) });

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

const ownsFile = (task: TaskScope, file: string): boolean =>
  task.files.some((pattern) => matchesModulePath(file, pattern));

/** The task may change only the files the plan gave it, and never the files arch keeps. */
export const checkFiles = (task: TaskScope, changedFiles: readonly string[]): GateCheck => {
  const outside = changedFiles.filter(
    (file) => (PROTECTED_FILES as readonly string[]).includes(file) || !ownsFile(task, file),
  );
  return outside.length === 0
    ? check("files", "files", true, `${plural(changedFiles.length, "file")} changed, all allowed`)
    : check(
        "files",
        "files",
        false,
        `${plural(outside.length, "file")} changed outside the task`,
        outside.map(
          (file) =>
            `${file}: not allowed; this task may change ${task.files.join(", ")}. Undo the change, or do it only in allowed files.`,
        ),
      );
};

export const checkScan = (result: { ok: true } | { ok: false; error: string }): GateCheck =>
  result.ok
    ? check("scan", "scan", true, "changed files scanned")
    : check("scan", "scan", false, "the changed files could not be scanned", [result.error]);

const describeViolation = (violation: Violation): string => {
  const evidence = violation.evidence[0]!;
  const where =
    evidence.kind === "edge"
      ? `${evidence.file}:${evidence.line}  ${evidence.text.trim()}`
      : evidence.kind === "file"
        ? evidence.file
        : `arch/spec.js ${evidence.path}`;
  return `${violation.rule}: ${violation.message} (${where})`;
};

const isInTask = (task: TaskScope, violation: Violation): boolean =>
  violation.evidence.some(
    (evidence) =>
      (evidence.kind === "edge" || evidence.kind === "file") && ownsFile(task, evidence.file),
  );

/** The rules the task names must pass in the files the task owns. */
export const checkTaskRules = (task: TaskScope, after: readonly Violation[]): GateCheck => {
  if (task.ruleIds.length === 0) return check("rules", "rules", true, "the task names no rules");
  const failing = after.filter(
    (violation) => task.ruleIds.includes(violation.rule) && isInTask(task, violation),
  );
  return failing.length === 0
    ? check("rules", "rules", true, `${task.ruleIds.join(", ")} pass in the task's files`)
    : check(
        "rules",
        "rules",
        false,
        `${plural(failing.length, "violation")} of the task's rules remain in its files`,
        failing.map(describeViolation),
      );
};

/**
 * What a violation is about, without its line: lines move when code is edited, and an old
 * violation that moved down two lines is not a new one.
 */
const regressionKeys = (violation: Violation): string[] =>
  violation.evidence.map((evidence) =>
    evidence.kind === "edge"
      ? `${violation.rule}|${evidence.file}|${evidence.to}`
      : evidence.kind === "file"
        ? `${violation.rule}|${evidence.file}`
        : `${violation.rule}|spec:${evidence.path}`,
  );

const countKeys = (violations: readonly Violation[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const key of violations.flatMap(regressionKeys)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
};

/** A task may leave violations in place for a later task, but must not add one anywhere in the repo. */
export const checkRegressions = (
  before: readonly Violation[],
  after: readonly Violation[],
): GateCheck => {
  const was = countKeys(before);
  const seen = new Map<string, number>();
  const added = after.filter((violation) =>
    regressionKeys(violation).some((key) => {
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      return count > (was.get(key) ?? 0);
    }),
  );
  return added.length === 0
    ? check("regressions", "no new violations", true, "no violation that was not there before")
    : check(
        "regressions",
        "no new violations",
        false,
        `${plural(added.length, "new violation")} anywhere in the repository`,
        added.map(describeViolation),
      );
};

export type CommandOutcome = {
  id: string;
  run: string;
  exitCode: number | null;
  timedOut: boolean;
  output: string;
};

export const checkCommands = (outcomes: readonly CommandOutcome[]): GateCheck => {
  const failed = outcomes.filter((outcome) => outcome.exitCode !== 0);
  return failed.length === 0
    ? check("commands", "commands", true, `${plural(outcomes.length, "command")} passed`)
    : check(
        "commands",
        "commands",
        false,
        `${failed.map((outcome) => outcome.id).join(", ")} failed`,
        failed.flatMap((outcome) => [
          `${outcome.id}: ${outcome.run} ${outcome.timedOut ? "timed out" : `exited with ${outcome.exitCode}`}`,
          ...outputTail(outcome.output, 40)
            .split("\n")
            .map((line) => `  ${line}`),
        ]),
      );
};
