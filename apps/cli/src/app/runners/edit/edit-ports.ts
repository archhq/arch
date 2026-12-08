import type { AskUserInput, EditPorts, ProposalOutcome } from "@arch/mcp";
import { type RulesResult, moduleEdges, specImpact } from "@arch/rules";
import type { ArchConfig, Facts, Impact, Patch, Spec } from "@arch/schema";
import { applyPatch, formatSpecIssue } from "@arch/spec";

export const MAX_PATCH_ATTEMPTS = 3;

export type AcceptedPatch = { patch: Patch; after: Spec; impact: Impact };

export type EditState = {
  spec: Spec;
  facts?: Facts;
  result?: RulesResult;
  unmapped: ArchConfig["unmapped"];
};

export type EditProposals = {
  ports: EditPorts;
  accepted(): AcceptedPatch | undefined;
  attempts(): number;
  lastIssues(): string[];
};

const issuesOf = (result: Extract<ReturnType<typeof applyPatch>, { ok: false }>): string[] =>
  result.issues.map(formatSpecIssue);

export const createEditProposals = (
  state: EditState,
  ask: (input: AskUserInput) => Promise<string | undefined>,
): EditProposals => {
  let accepted: AcceptedPatch | undefined;
  let attempts = 0;
  let lastIssues: string[] = [];
  const impactOf = (after: Spec): Impact =>
    specImpact({
      before: state.spec,
      after,
      ...(state.facts ? { facts: state.facts } : {}),
      unmapped: state.unmapped,
    });
  const propose = (patch: Patch): ProposalOutcome => {
    if (accepted || attempts >= MAX_PATCH_ATTEMPTS) return { kind: "exhausted" };
    attempts++;
    const applied = applyPatch(state.spec, patch);
    if (!applied.ok) {
      lastIssues = issuesOf(applied);
      return { kind: "rejected", issues: lastIssues, subject: "patch", tool: "propose_spec_patch" };
    }
    accepted = { patch, after: applied.spec, impact: impactOf(applied.spec) };
    return { kind: "accepted", notes: [`Impact: ${accepted.impact.summary}`], subject: "patch" };
  };
  const ports: EditPorts = {
    facts: () =>
      state.result && {
        edges: moduleEdges(state.result.graph).map((edge) => ({
          from: edge.from,
          to: edge.to,
          evidence: edge.evidence.map((fact) => ({
            file: fact.from,
            line: fact.line,
            text: fact.text,
          })),
        })),
        unmapped: state.result.files.unmapped,
      },
    violations: () => state.result?.violations,
    impact: (patch) => {
      const applied = applyPatch(state.spec, patch);
      return applied.ok
        ? { ok: true, impact: impactOf(applied.spec) }
        : { ok: false, issues: issuesOf(applied) };
    },
    propose,
    ask,
  };
  return {
    ports,
    accepted: () => accepted,
    attempts: () => attempts,
    lastIssues: () => lastIssues,
  };
};
