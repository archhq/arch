import {
  createEditHandlers,
  createPlanHandlers,
  createSpecHandlers,
  startSessionHost,
} from "@arch/mcp";
import { PLAN_SYSTEM_PROMPT } from "@arch/migrate";
import { type AgentOutcome, runAgent } from "@arch/providers";
import type { ProviderProfile } from "@arch/schema";
import type { RulesResult } from "@arch/rules";
import { sessionsPath } from "@arch/store";
import { moduleEdges } from "@arch/rules";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import type { PlanProposals } from "./plan-proposals.ts";

export const PLAN_TIMEOUT_MS = 15 * 60_000;

export type PlanAgentRequest = {
  profile: ProviderProfile;
  root: string;
  /** The spec file the agent reads: the spec the code has to match. */
  specPath: string;
  prompt: string;
  result: RulesResult;
  proposals: PlanProposals;
};

const NO_PATCHES = "Patches are not used while planning. Read the violations without a patch.";

/** Runs the plan role with read-only access to the spec, the facts and the rules, and a submit_plan tool. */
export const runPlanAgent = async (
  ctx: CliContext,
  request: PlanAgentRequest,
): Promise<AgentOutcome> => {
  const { result } = request;
  const reading = createEditHandlers({
    facts: () => ({
      edges: moduleEdges(result.graph).map((edge) => ({
        from: edge.from,
        to: edge.to,
        evidence: edge.evidence.map((fact) => ({
          file: fact.from,
          line: fact.line,
          text: fact.text,
        })),
      })),
      unmapped: result.files.unmapped,
    }),
    violations: () => result.violations,
    impact: () => ({ ok: false, issues: [NO_PATCHES] }),
    propose: () => ({ kind: "exhausted" }),
    ask: async () => undefined,
  });
  const sessionsDir = sessionsPath(ctx.paths);
  const host = await startSessionHost({
    handlers: {
      ...createSpecHandlers(request.specPath),
      get_facts: reading.get_facts,
      check_rules: reading.check_rules,
      ...createPlanHandlers(request.proposals.submit),
    },
    dir: sessionsDir,
  });
  try {
    return await runAgent(
      adapterFor(ctx, request.profile),
      {
        kind: "plan",
        cwd: request.root,
        systemPrompt: PLAN_SYSTEM_PROMPT,
        prompt: request.prompt,
        mcpSession: host.sessionId,
        mcp: {
          ...ctx.mcpCommand,
          args: [...ctx.mcpCommand.args, "--session", host.sessionId],
          sessionsDir,
        },
        access: "read",
        timeoutMs: PLAN_TIMEOUT_MS,
        ...(request.profile.model ? { model: request.profile.model } : {}),
      },
      new AbortController().signal,
    );
  } finally {
    await host.close();
  }
};
