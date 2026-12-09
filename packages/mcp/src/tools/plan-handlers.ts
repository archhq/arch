import type { Plan } from "@arch/schema";
import { type ProposalOutcome, formatProposalReply } from "./init-handlers.ts";
import type { ToolHandlers } from "./registry.ts";

export const createPlanHandlers = (
  onSubmit: (plan: Plan) => ProposalOutcome,
): Pick<ToolHandlers, "submit_plan"> => ({
  submit_plan: async (plan) => formatProposalReply(onSubmit(plan)),
});
