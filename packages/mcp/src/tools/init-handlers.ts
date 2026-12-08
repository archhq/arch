import { type Cases, match } from "@arch/schema";
import type { ToolReply } from "./define-tool.ts";
import type { ProposeSpecInput } from "./propose-spec-tool.ts";
import type { ToolHandlers } from "./registry.ts";

export type ProposalOutcome =
  | { kind: "accepted"; notes: string[] }
  | { kind: "rejected"; issues: string[] }
  | { kind: "exhausted" };

const REPLIES: Cases<"kind", ProposalOutcome, ToolReply> = {
  accepted: (outcome) => ({
    text: ["The spec is accepted. You are done.", ...outcome.notes].join("\n"),
  }),
  rejected: (outcome) => ({
    text: `The spec is rejected. Fix these and call propose_spec again:\n- ${outcome.issues.join("\n- ")}`,
    isError: true,
  }),
  exhausted: () => ({
    text: "No more attempts are allowed. Stop and say what you could not fix.",
    isError: true,
  }),
};

export const formatProposalReply = (outcome: ProposalOutcome): ToolReply =>
  match(outcome, "kind", REPLIES);

export const createInitHandlers = (
  onPropose: (input: ProposeSpecInput) => ProposalOutcome,
): Pick<ToolHandlers, "propose_spec"> => ({
  propose_spec: async (input) => formatProposalReply(onPropose(input)),
});
