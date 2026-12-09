import type { ProposalOutcome } from "@arch/mcp";
import { checkPlan } from "@arch/migrate";
import type { Impact, Plan, Spec } from "@arch/schema";

export const MAX_PLAN_ATTEMPTS = 3;

export type PlanTarget = {
  after: Spec;
  impact: Impact;
  knownFiles: readonly string[];
};

export type PlanProposals = {
  submit(plan: Plan): ProposalOutcome;
  accepted(): { plan: Plan; order: string[] } | undefined;
  attempts(): number;
  lastIssues(): string[];
};

/** Takes plans from the agent until one passes checkPlan, at most MAX_PLAN_ATTEMPTS times. */
export const createPlanProposals = (target: PlanTarget): PlanProposals => {
  let accepted: { plan: Plan; order: string[] } | undefined;
  let attempts = 0;
  let lastIssues: string[] = [];
  return {
    submit: (plan) => {
      if (accepted || attempts >= MAX_PLAN_ATTEMPTS) return { kind: "exhausted" };
      attempts++;
      const checked = checkPlan({ plan, ...target });
      if (!checked.ok) {
        lastIssues = checked.issues;
        return { kind: "rejected", issues: checked.issues, subject: "plan", tool: "submit_plan" };
      }
      accepted = { plan, order: checked.order };
      return {
        kind: "accepted",
        notes: [`${plan.tasks.length} ${plan.tasks.length === 1 ? "task" : "tasks"}`],
        subject: "plan",
      };
    },
    accepted: () => accepted,
    attempts: () => attempts,
    lastIssues: () => lastIssues,
  };
};
