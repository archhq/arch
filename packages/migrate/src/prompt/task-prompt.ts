import type { Facts, PlanTask, Spec } from "@arch/schema";
import { isGlobPath, matchesModulePath } from "@arch/spec";

export const MIGRATE_SYSTEM_PROMPT = `You change the code of a repository, one task at a time, so that it matches a new architecture spec. arch, a tool that checks architecture without AI, hands you one task, the rules it must satisfy and the lines of code that break them.
Change only the files the task allows. Keep the code building and the tests passing. Do not edit arch/spec.js or arch/facts.json.
Before you finish, call check_rules to see the violations on your changes, and fix what the task's rules still report. Then call report_task_done with a short summary of what you did.`;

export const FIX_SYSTEM_PROMPT = `You fix the result of a migration task that did not pass arch's checks. You get the task, what failed and the evidence. Change only the files the task allows, keep the code building, call check_rules, then call report_task_done with a short summary.`;

/** Rough, and on purpose: four characters to a token. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

export const DEFAULT_PROMPT_BUDGET = 6000;

export type TaskPromptInput = {
  /** The spec the code is moving to. */
  spec: Spec;
  facts: Facts;
  task: PlanTask;
  position: number;
  total: number;
  budgetTokens?: number;
  /** What the gates found on an earlier attempt, for the fix role. */
  feedback?: string;
};

type Detail = { maxEdges: number; contractMethods: boolean };

const DETAILS: readonly Detail[] = [
  { maxEdges: Number.POSITIVE_INFINITY, contractMethods: true },
  { maxEdges: 20, contractMethods: true },
  { maxEdges: 5, contractMethods: true },
  { maxEdges: 5, contractMethods: false },
];

const STATIC_PREFIX_END = /[*?[\]{}]/;
const staticPrefix = (path: string): string =>
  (path.split(STATIC_PREFIX_END)[0] ?? "").replace(/^\.\//, "");

const touches = (modulePath: string, pattern: string): boolean => {
  const a = staticPrefix(modulePath);
  const b = staticPrefix(pattern);
  return a.startsWith(b) || b.startsWith(a);
};

const contractNames = ({ spec, task }: TaskPromptInput): string[] => {
  const text = `${task.title} ${task.goal}`;
  const fromModules = Object.values(spec.modules)
    .filter((module) => task.files.some((pattern) => touches(module.path, pattern)))
    .flatMap((module) => [...module.provides, ...module.consumes]);
  const named = Object.keys(spec.contracts).filter((name) => text.includes(name));
  return [...new Set([...named, ...fromModules])].filter((name) => name in spec.contracts).sort();
};

const contractLine = (spec: Spec, name: string, detail: Detail): string => {
  const contract = spec.contracts[name]!;
  const members = [...contract.methods, ...contract.events.map((event) => `event ${event}`)];
  return `Contract ${name}${contract.owner ? ` (owner layer: ${contract.owner})` : ""}${
    detail.contractMethods && members.length > 0 ? `: ${members.join(", ")}` : ""
  }`;
};

const ruleLine = (spec: Spec, id: string): string => {
  const why = spec.rules.find((rule) => rule.id === id)?.why;
  return `Rule ${id}.${why ? ` Why: ${why}` : ""}`;
};

const edgeLines = ({ facts, task }: TaskPromptInput, detail: Detail): string[] => {
  const lines = task.resolves.map((ref) => {
    const edge = facts.edges.find((entry) => entry.from === ref.from && entry.line === ref.line);
    return `  ${ref.from}:${ref.line}${edge ? `  ${edge.text.trim()}` : ""}`;
  });
  const shown = lines.slice(0, detail.maxEdges);
  const more = lines.length - shown.length;
  return more > 0 ? [...shown, `  … and ${more} more edges, see check_rules`] : shown;
};

const render = (input: TaskPromptInput, detail: Detail): string => {
  const { spec, task, position, total, feedback } = input;
  const rules = task.ruleIds.map((id) => ruleLine(spec, id));
  const contracts = contractNames(input).map((name) => contractLine(spec, name, detail));
  const edges = edgeLines(input, detail);
  const files = task.files.map((file) => (isGlobPath(file) ? file : `${file}`));
  const sections = [
    `You are migrating ${spec.name} to a new architecture. Task ${task.id} of ${total} (${position} to run).`,
    `Goal: ${task.goal}`,
    `Done when: ${
      task.ruleIds.length > 0
        ? `rules ${task.ruleIds.join(" and ")} pass for the files of this task, `
        : ""
    }and no violation that was not there before this task appears after it.`,
    ...(contracts.length > 0 ? [contracts.join("\n")] : []),
    ...(rules.length > 0 ? [rules.join("\n")] : []),
    ...(edges.length > 0
      ? [`Edges to remove (evidence from facts.json):\n${edges.join("\n")}`]
      : []),
    `Files you may change: ${files.join(", ")}`,
    ...(feedback ? [`The last attempt did not pass:\n${feedback}`] : []),
    "Call check_rules before you finish, then report_task_done.",
  ];
  return `${sections.join("\n\n")}\n`;
};

/** The prompt for one task. Drops detail (evidence lines, then contract members) until it fits the budget. */
export const buildTaskPrompt = (input: TaskPromptInput): string => {
  const budget = input.budgetTokens ?? DEFAULT_PROMPT_BUDGET;
  let prompt = "";
  for (const detail of DETAILS) {
    prompt = render(input, detail);
    if (estimateTokens(prompt) <= budget) return prompt;
  }
  return prompt;
};

export const taskOwnsFile = (task: Pick<PlanTask, "files">, file: string): boolean =>
  task.files.some((pattern) => matchesModulePath(file, pattern));
