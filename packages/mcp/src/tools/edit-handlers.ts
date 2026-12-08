import type { Impact, Patch, Violation } from "@arch/schema";
import type { AskUserInput } from "./edit-tools.ts";
import { type ProposalOutcome, formatProposalReply } from "./init-handlers.ts";
import type { ToolHandlers } from "./registry.ts";

export const MAX_QUESTIONS = 3;
const ALL_EVIDENCE_LIMIT = 30;
const NO_FACTS = "There are no facts yet (arch scan has not run), so only the spec is known.";
export const NO_USER_REPLY = "No user is available. Decide yourself and say so in the rationale.";

export type FactsEdge = {
  from: string;
  to: string;
  evidence: { file: string; line: number; text: string }[];
};
export type FactsSummary = { edges: FactsEdge[]; unmapped: string[] };

export type EditPorts = {
  facts(): FactsSummary | undefined;
  violations(): Violation[] | undefined;
  impact(patch: Patch): { ok: true; impact: Impact } | { ok: false; issues: string[] };
  propose(patch: Patch): ProposalOutcome;
  ask(input: AskUserInput): Promise<string | undefined>;
};

const evidenceLine = (evidence: FactsEdge["evidence"][number]): string =>
  `    ${evidence.file}:${evidence.line}  ${evidence.text.trim()}`;

export const formatFacts = (summary: FactsSummary, module?: string): string => {
  const edges = module
    ? summary.edges.filter((edge) => edge.from === module || edge.to === module)
    : summary.edges;
  const lines = edges.flatMap((edge) => {
    const shown = module ? edge.evidence.slice(0, ALL_EVIDENCE_LIMIT) : edge.evidence.slice(0, 1);
    const more = edge.evidence.length - shown.length;
    return [
      `${edge.from} → ${edge.to} (${edge.evidence.length} ${edge.evidence.length === 1 ? "edge" : "edges"})`,
      ...shown.map(evidenceLine),
      ...(more > 0 ? [`    … ${more} more`] : []),
    ];
  });
  const header = module
    ? `Dependencies of ${module} in the code:`
    : "Dependencies between modules in the code:";
  return [
    header,
    ...(lines.length > 0 ? lines : ["  none"]),
    ...(module || summary.unmapped.length === 0
      ? []
      : [`Files in no module: ${summary.unmapped.join(", ")}`]),
  ].join("\n");
};

const violationLine = (violation: Violation): string => {
  const evidence = violation.evidence[0]!;
  const where =
    evidence.kind === "edge"
      ? `${evidence.file}:${evidence.line}`
      : evidence.kind === "file"
        ? evidence.file
        : `arch/spec.js ${evidence.path}`;
  return `- [${violation.severity}] ${violation.rule}: ${violation.message} (${where}; why: ${violation.why})`;
};

export const formatViolations = (violations: readonly Violation[]): string =>
  violations.length === 0
    ? "No violations."
    : [
        `${violations.length} ${violations.length === 1 ? "violation" : "violations"}:`,
        ...violations.map(violationLine),
      ].join("\n");

export const formatImpact = (impact: Impact): string => {
  const modules = impact.modules;
  return [
    `Impact: ${impact.summary}`,
    ...(impact.violations.added.length > 0
      ? ["New violations:", ...impact.violations.added.map(violationLine)]
      : []),
    ...(impact.violations.resolved.length > 0
      ? ["Resolved:", ...impact.violations.resolved.map(violationLine)]
      : []),
    ...(impact.files.length > 0
      ? [
          "Files to change:",
          ...impact.files.map((file) => `- ${file.file}: ${file.reasons.join("; ")}`),
        ]
      : []),
    ...[
      ["added", modules.added],
      ["removed", modules.removed],
      ["renamed", modules.renamed.map((entry) => `${entry.from} → ${entry.to}`)],
      ["moved", modules.moved.map((entry) => `${entry.name} ${entry.from} → ${entry.to}`)],
      ["with changed dependencies", modules.depsChanged],
    ].flatMap(([label, names]) =>
      names!.length > 0 ? [`Modules ${label}: ${(names as string[]).join(", ")}`] : [],
    ),
  ].join("\n");
};

export const createEditHandlers = (
  ports: EditPorts,
): Pick<ToolHandlers, "get_facts" | "check_rules" | "propose_spec_patch" | "ask_user"> => {
  let questions = 0;
  return {
    get_facts: async ({ module }) => {
      const summary = ports.facts();
      return { text: summary ? formatFacts(summary, module) : NO_FACTS };
    },
    check_rules: async ({ patch }) => {
      if (!patch) {
        const violations = ports.violations();
        return { text: violations ? formatViolations(violations) : NO_FACTS };
      }
      const tried = ports.impact(patch);
      return tried.ok
        ? { text: formatImpact(tried.impact) }
        : { text: `The patch does not apply:\n- ${tried.issues.join("\n- ")}`, isError: true };
    },
    propose_spec_patch: async (patch) => formatProposalReply(ports.propose(patch)),
    ask_user: async (input) => {
      if (questions >= MAX_QUESTIONS) {
        return {
          text: `You already asked ${MAX_QUESTIONS} questions. Decide yourself and say so in the rationale.`,
          isError: true,
        };
      }
      questions++;
      const answer = await ports.ask(input);
      return { text: answer === undefined ? NO_USER_REPLY : `The user answered: ${answer}` };
    },
  };
};
