import { INIT_SYSTEM_PROMPT } from "@arch/facts";
import { type ProposalOutcome, createInitHandlers, startSessionHost } from "@arch/mcp";
import { runAgent } from "@arch/providers";
import type { ProviderProfile, Spec } from "@arch/schema";
import { checkDraft } from "@arch/spec";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { interruptSignal } from "@/shared/lib/interrupt-signal.ts";
import { reportActivity } from "@/app/runners/project/agent-activity.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { plural } from "@/shared/lib/format.ts";

export const MAX_PROPOSALS = 3;
export const DRAFT_TIMEOUT_MS = 15 * 60_000;

export type DraftRequest = {
  profile: ProviderProfile;
  root: string;
  files: readonly string[];
  prompt: string;
};

type Proposals = {
  accepted?: Spec;
  issues: string[];
  count: number;
  onPropose(spec: unknown): ProposalOutcome;
};

const createProposals = (files: readonly string[]): Proposals => {
  const proposals: Proposals = {
    issues: [],
    count: 0,
    onPropose: (spec) => {
      if (proposals.accepted || proposals.count >= MAX_PROPOSALS) return { kind: "exhausted" };
      proposals.count++;
      const checked = checkDraft(spec, files);
      if (!checked.ok) {
        proposals.issues = checked.issues;
        return { kind: "rejected", issues: checked.issues };
      }
      proposals.accepted = checked.spec;
      const unmapped = checked.unmapped.length;
      return {
        kind: "accepted",
        notes: unmapped > 0 ? [`${plural(unmapped, "file")} belong to no module.`] : [],
      };
    },
  };
  return proposals;
};

export const draftSpec = async (ctx: CliContext, request: DraftRequest): Promise<Spec> => {
  const proposals = createProposals(request.files);
  const sessionsDir = sessionsPath(ctx.paths);
  const host = await startSessionHost({
    handlers: createInitHandlers((input) => proposals.onPropose(input.spec)),
    dir: sessionsDir,
  });
  const interrupt = interruptSignal(ctx);
  try {
    const outcome = await runAgent(
      adapterFor(ctx, request.profile),
      {
        kind: "edit",
        cwd: request.root,
        systemPrompt: INIT_SYSTEM_PROMPT,
        prompt: request.prompt,
        mcpSession: host.sessionId,
        mcp: {
          ...ctx.mcpCommand,
          args: [...ctx.mcpCommand.args, "--session", host.sessionId],
          sessionsDir,
        },
        access: "read",
        timeoutMs: DRAFT_TIMEOUT_MS,
        ...(request.profile.model ? { model: request.profile.model } : {}),
      },
      interrupt.signal,
      reportActivity(ctx.onActivity),
    );
    if (proposals.accepted) return proposals.accepted;
    const reasons = proposals.issues.length > 0 ? proposals.issues : outcome.errors;
    throw new CliError(
      `arch: the edit agent did not propose a valid spec after ${plural(proposals.count, "attempt")}`,
      {
        hint:
          reasons.length > 0
            ? `Last problems:\n- ${reasons.join("\n- ")}`
            : "Run arch init again, or write arch/spec.js by hand.",
      },
    );
  } finally {
    interrupt.release();
    await host.close();
  }
};
