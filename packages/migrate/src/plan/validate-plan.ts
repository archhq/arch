import type { Impact, Plan, PlanTask, Spec, Violation } from "@arch/schema";
import { stronglyConnected } from "@arch/rules";
import { isGlobPath, matchesModulePath } from "@arch/spec";

/** The rule ids every spec has without declaring them. */
export const BUILT_IN_RULE_IDS = ["layers", "contracts", "flows", "mapping"] as const;

export type PlanCheckInput = {
  plan: Plan;
  /** The spec the code has to match. */
  after: Spec;
  /** What the spec change means on the code as it is. */
  impact: Impact;
  /** Every file of the project, as the last scan saw it. */
  knownFiles: readonly string[];
};

export type PlanCheck = { ok: true; order: string[] } | { ok: false; issues: string[] };

const STATIC_PREFIX_END = /[*?[\]{}]/;

const staticPrefix = (path: string): string =>
  (path.split(STATIC_PREFIX_END)[0] ?? "").replace(/^\.\//, "");

const overlaps = (left: string, right: string): boolean => {
  const a = staticPrefix(left);
  const b = staticPrefix(right);
  return a.startsWith(b) || b.startsWith(a);
};

const cycleIssues = (tasks: readonly PlanTask[]): string[] =>
  stronglyConnected(new Map(tasks.map((task) => [task.id, task.dependsOn])))
    .filter((component) => component.length > 1)
    .map((component) => `tasks ${component.join(", ")} depend on each other; break the cycle`);

/** Runs tasks in the order of the plan whenever their dependencies allow it. */
const runOrder = (tasks: readonly PlanTask[]): string[] => {
  const done = new Set<string>();
  const order: string[] = [];
  while (order.length < tasks.length) {
    const next = tasks.find(
      (task) => !done.has(task.id) && task.dependsOn.every((id) => done.has(id)),
    );
    if (!next) break;
    done.add(next.id);
    order.push(next.id);
  }
  return order;
};

const isCovered = (file: string, tasks: readonly PlanTask[]): boolean =>
  tasks.some((task) => task.files.some((pattern) => matchesModulePath(file, pattern)));

const ruleIssues = (tasks: readonly PlanTask[], after: Spec): string[] => {
  const known = new Set<string>([...BUILT_IN_RULE_IDS, ...after.rules.map((rule) => rule.id)]);
  return tasks.flatMap((task) =>
    task.ruleIds
      .filter((id) => !known.has(id))
      .map((id) => `task ${task.id} names rule "${id}", which the spec does not have`),
  );
};

const edgeEvidence = (violation: Violation) =>
  violation.evidence.flatMap((evidence) => (evidence.kind === "edge" ? [evidence] : []));

/** Every edge that breaks a rule in the new spec has to be someone's work. */
const coverageIssues = (tasks: readonly PlanTask[], impact: Impact): string[] => {
  const resolved = new Set(
    tasks.flatMap((task) => task.resolves.map((ref) => `${ref.from}:${ref.line}`)),
  );
  const uncovered = impact.violations.added.flatMap((violation) =>
    edgeEvidence(violation)
      .filter(
        (evidence) =>
          !resolved.has(`${evidence.file}:${evidence.line}`) && !isCovered(evidence.file, tasks),
      )
      .map(
        (evidence) =>
          `${violation.rule} is broken at ${evidence.file}:${evidence.line} (${violation.message}) and no task resolves it or owns the file`,
      ),
  );
  const unmoved = impact.files
    .filter((entry) => entry.from !== entry.to && !isCovered(entry.file, tasks))
    .map(
      (entry) => `${entry.file} has to change (${entry.reasons.join("; ")}) and no task owns it`,
    );
  return [...uncovered, ...unmoved];
};

const fileIssues = (
  tasks: readonly PlanTask[],
  after: Spec,
  impact: Impact,
  knownFiles: readonly string[],
): string[] => {
  const newPaths = impact.modules.added.map((name) => after.modules[name]!.path);
  return tasks.flatMap((task) =>
    task.files
      .filter(
        (pattern) =>
          !knownFiles.some((file) => matchesModulePath(file, pattern)) &&
          !newPaths.some((path) => overlaps(pattern, path)),
      )
      .map(
        (pattern) =>
          `task ${task.id} lists ${pattern}${isGlobPath(pattern) ? ", which matches no file" : ", which does not exist"}`,
      ),
  );
};

/** The decisions about a plan the agent hands in: code, not the agent, says if it is good enough to run. */
export const checkPlan = (input: PlanCheckInput): PlanCheck => {
  const { plan, after, impact, knownFiles } = input;
  const cycles = cycleIssues(plan.tasks);
  const issues = [
    ...cycles,
    ...ruleIssues(plan.tasks, after),
    ...fileIssues(plan.tasks, after, impact, knownFiles),
    ...coverageIssues(plan.tasks, impact),
  ];
  return issues.length > 0 ? { ok: false, issues } : { ok: true, order: runOrder(plan.tasks) };
};
