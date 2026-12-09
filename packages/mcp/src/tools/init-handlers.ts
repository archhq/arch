import { type Cases, match } from "@arch/schema";
import type { ToolReply } from "./define-tool.ts";
import type { ProposeSpecInput } from "./propose-spec-tool.ts";
import type { ToolHandlers } from "./registry.ts";

type ProposalSubject = {
  subject?: "spec" | "patch" | "plan";
  tool?: "propose_spec" | "propose_spec_patch" | "submit_plan";
};

export type ProposalOutcome =
  | ({ kind: "accepted"; notes: string[] } & ProposalSubject)
  | ({ kind: "rejected"; issues: string[] } & ProposalSubject)
  | { kind: "exhausted" };

const REPLIES: Cases<"kind", ProposalOutcome, ToolReply> = {
  accepted: (outcome) => ({
    text: [`The ${outcome.subject ?? "spec"} is accepted. You are done.`, ...outcome.notes].join(
      "\n",
    ),
  }),
  rejected: (outcome) => ({
    text: `The ${outcome.subject ?? "spec"} is rejected. Fix these and call ${outcome.tool ?? "propose_spec"} again:\n- ${outcome.issues.join("\n- ")}`,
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
