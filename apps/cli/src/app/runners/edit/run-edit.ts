import { buildEditPrompt, checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import type { AskUserInput } from "@arch/mcp";
import { withExistingViolations } from "@arch/migrate";
import { checkRules } from "@arch/rules";
import type { Impact, Migration, Patch, ProviderProfile, Spec } from "@arch/schema";
import { findProjectRoot, projectPaths, writeSpecFile } from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { plural } from "@/shared/lib/format.ts";
import { type EditRow, editReviewRows } from "@/features/edit/lib/edit-review-rows.ts";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { viewNotice } from "@/features/graph/lib/view-notice.ts";
import { loadProjectConfig, loadProjectSpec } from "@/app/runners/project/load-project.ts";
import { runMigrateCommand } from "@/app/runners/migrate/run-migrate.ts";
import { confirmStart } from "@/app/runners/plan/confirm-start.ts";
import { planMigration } from "@/app/runners/plan/run-plan.ts";
import { withBusy } from "@/app/runners/home/with-busy.ts";
import { roleProvider } from "@/app/runners/scan/role-provider.ts";
import { mergeMigration } from "@/app/runners/migrate/merge-migration.ts";
import { type EarlyPlan, dropPlan, planEarly } from "./early-plan.ts";
import { proposalViews } from "./proposal-views.ts";
import type { ProposalShown } from "./launch-edit.tsx";
import type { EditState } from "./edit-ports.ts";
import { type EditRecord, openEditRecord } from "./edit-record.ts";
import { type PatchOutcome, proposePatch } from "./propose-patch.ts";

export type EditArgs = { prompt?: string; yes?: boolean; migrate?: boolean };

const promptOf = (args: EditArgs): string => {
  const prompt = args.prompt?.trim();
  if (prompt) return prompt;
  throw new CliError("arch: say what to change", {
    exitCode: EXIT.usage,
    hint: 'For example: arch edit "move storage behind a TableRepo contract"',
  });
};

/** The impact line with what is already broken, since the plan fixes that along with the change. */
const impactLine = (state: EditState, after: Spec, impact: Impact): string =>
  state.facts
    ? withExistingViolations(
        impact,
        checkRules({ spec: after, facts: state.facts, unmapped: state.unmapped }).violations,
      ).summary
    : impact.summary;

const decide = async (
  ctx: CliContext,
  proposal: { rows: EditRow[]; shown: () => ProposalShown },
  args: EditArgs,
): Promise<EditDecision | undefined> => {
  if (ctx.interactive) {
    const { launchProposal } = await import("@/app/runners/edit/launch-edit.tsx");
    return launchProposal(proposal.shown());
  }
  ctx.out(`${proposal.rows.map((row) => row.text).join("\n")}\n`);
  if (!args.yes) return undefined;
  return args.migrate ? { kind: "migrate" } : { kind: "apply" };
};

const askUser =
  (ctx: CliContext) =>
  async (input: AskUserInput): Promise<string | undefined> => {
    if (!ctx.interactive) return undefined;
    const { launchQuestion } = await import("@/app/runners/edit/launch-edit.tsx");
    return launchQuestion(input);
  };

const editState = async (ctx: CliContext) => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const spec = await loadProjectSpec(paths);
  const facts = readFacts(paths.factsPath);
  if (facts.kind !== "ok") {
    const notice = viewNotice(facts, undefined);
    if (notice) ctx.err(`${notice}\n`);
    return { paths, config, state: { spec, unmapped: config.unmapped } satisfies EditState };
  }
  const notice = viewNotice(
    facts,
    checkFreshness(facts.facts, readProjectSources(paths.root, config).files),
  );
  if (notice) ctx.err(`${notice}\n`);
  const result = checkRules({ spec, facts: facts.facts, unmapped: config.unmapped });
  return {
    paths,
    config,
    state: { spec, facts: facts.facts, result, unmapped: config.unmapped } satisfies EditState,
  };
};

const MAX_AGENT_WORDS = 400;

/** What the agent did say when it never proposed: its own words, or why it stopped. */
const silentAgent = ({ agent, issues }: PatchOutcome): string => {
  const said = agent.message?.trim();
  const why = [
    `exit code ${agent.exitCode}`,
    ...(agent.errors.length > 0 ? agent.errors : issues),
  ].join("; ");
  return said
    ? `The agent said:\n${said.split(/\s+/).slice(0, MAX_AGENT_WORDS).join(" ")}\n(${why}). Answer it in a new request, or be more specific.`
    : `It stopped without a message (${why}). Try again, or be more specific.`;
};

const runAndRecord = async (
  ctx: CliContext,
  record: EditRecord,
  profile: ProviderProfile,
  run: (busy: CliContext) => Promise<PatchOutcome>,
  title: string,
): Promise<PatchOutcome & { runId: string }> => {
  const runId = await record.run(profile);
  const outcome = await withBusy(ctx, title, run);
  await record.finish(runId, outcome.agent, outcome.accepted !== undefined);
  if (outcome.accepted) return { ...outcome, runId };
  if (outcome.attempts === 0) {
    throw new CliError(`arch: the edit agent ended without proposing a patch`, {
      hint: silentAgent(outcome),
    });
  }
  throw new CliError(
    `arch: the edit agent did not propose a valid patch after ${plural(outcome.attempts, "attempt")}`,
    {
      hint:
        outcome.issues.length > 0
          ? `Last problems:\n- ${outcome.issues.join("\n- ")}`
          : "Try again with a more specific request, or edit arch/spec.js by hand.",
    },
  );
};

export const runEditCommand = async (ctx: CliContext, args: EditArgs): Promise<number> => {
  const request = promptOf(args);
  const { paths, config, state } = await editState(ctx);
  const editor = roleProvider(ctx, "edit", config);
  const base = {
    request,
    modules: Object.entries(state.spec.modules).map(
      ([name, module]) => `${name} (${module.layer}) ${module.path}`,
    ),
    violations: (state.result?.violations ?? []).map(
      (violation) => `${violation.rule}: ${violation.message}`,
    ),
  };
  const record = openEditRecord(paths.root, ctx.now);
  try {
    const ask = askUser(ctx);
    const propose = (prompt: string) => (busy: CliContext) =>
      proposePatch(busy, {
        profile: editor,
        root: paths.root,
        specPath: paths.specPath,
        prompt,
        state,
        ask,
      });
    let outcome = await runAndRecord(
      ctx,
      record,
      editor,
      propose(buildEditPrompt(base)),
      `Editing the spec with ${editor.name}`,
    );
    for (;;) {
      const accepted = outcome.accepted!;
      const proposalId = await record.propose(
        outcome.runId,
        request,
        accepted.patch,
        accepted.impact,
      );
      const rows = editReviewRows(accepted.patch, accepted.impact);
      const early: EarlyPlan | undefined = ctx.interactive
        ? await planEarly(ctx, paths, config, {
            before: state.spec,
            after: accepted.after,
            patch: accepted.patch,
            proposalId,
          })
        : undefined;
      const decision = await decide(
        ctx,
        {
          rows,
          shown: () => ({
            views: proposalViews(state, accepted.after),
            request,
            rationale: accepted.patch.rationale,
            impact: impactLine(state, accepted.after, accepted.impact),
            tasks: early?.tasks ?? [],
            ...(early?.note ? { note: early.note } : {}),
          }),
        },
        args,
      );
      if (decision === undefined) {
        ctx.err(
          'Nothing written. Run arch edit --yes "…" to apply it, or arch edit in a terminal to review it.\n',
        );
        return EXIT.error;
      }
      if (decision.kind !== "approve" && early?.migration)
        await dropPlan(paths.root, early.migration, ctx.now());
      if (decision.kind === "discard") {
        await record.decide(proposalId, "rejected");
        ctx.err("Discarded; arch/spec.js is unchanged.\n");
        return EXIT.cancelled;
      }
      if (decision.kind === "migrate" || decision.kind === "approve") {
        if (ctx.interactive && !(await confirmStart(ctx, paths.root))) continue;
        await record.decide(proposalId, "approved");
        const planned =
          early?.migration || (early && !early.note)
            ? { exitCode: EXIT.ok, ...(early.migration ? { migration: early.migration } : {}) }
            : await planMigration(
                ctx,
                paths,
                config,
                { before: state.spec, after: accepted.after, patch: accepted.patch, proposalId },
                // what already breaks a rule is planned with the change, so the code ends up matching the spec
                { fix: true },
              );
        if (planned.exitCode !== EXIT.ok) return planned.exitCode;
        if (!planned.migration) {
          if (decision.kind === "approve")
            return writeApproved(ctx, paths.specPath, state.spec, accepted);
          return planned.exitCode;
        }
        const code = await runMigrateCommand(ctx, {});
        if (decision.kind === "approve" && code === EXIT.ok)
          mergeApproved(ctx, paths.root, planned.migration);
        return code;
      }
      if (decision.kind === "apply") {
        await record.decide(proposalId, "approved");
        return writeApproved(ctx, paths.specPath, state.spec, accepted);
      }
      await record.decide(proposalId, "superseded");
      const prompt = buildEditPrompt({
        ...base,
        previous: patchText(accepted.patch),
        feedback: decision.feedback,
      });
      outcome = await runAndRecord(
        ctx,
        record,
        editor,
        propose(prompt),
        `Changing the patch with ${editor.name}`,
      );
    }
  } finally {
    record.close();
  }
};

const writeApproved = async (
  ctx: CliContext,
  specPath: string,
  before: Spec,
  accepted: { after: Spec; impact: { summary: string } },
): Promise<number> => {
  const written = await writeSpecFile(specPath, before, accepted.after);
  if (written.mode === "regenerated")
    ctx.err(`${colors(ctx.color).yellow("!")} ${written.warning}\n`);
  ctx.out(
    `${colors(ctx.color).green("✓")} Updated arch/spec.js: ${accepted.impact.summary}. Review the diff, then run arch check.\n`,
  );
  return EXIT.ok;
};

const mergeApproved = (ctx: CliContext, root: string, migration: Migration): void => {
  const merged = mergeMigration(root, migration);
  ctx.out(
    merged.ok
      ? `${colors(ctx.color).green("✓")} Merged ${migration.branch} into ${merged.into}\n`
      : `Could not merge ${migration.branch}: ${merged.message}. It is kept; merge it by hand.\n`,
  );
};

const patchText = (patch: Patch): string => JSON.stringify(patch, null, 2);
