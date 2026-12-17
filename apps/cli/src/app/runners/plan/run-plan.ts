import { isDeepStrictEqual } from "node:util";
import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import {
  PLAN_SYSTEM_PROMPT,
  buildPlanPrompt,
  diffToOperations,
  git,
  withExistingViolations,
} from "@arch/migrate";
import { checkRules, specImpact } from "@arch/rules";
import type { ArchConfig, Migration, Patch, Spec } from "@arch/schema";
import { type ProjectPaths, findProjectRoot, projectPaths, writeSpecFile } from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { plural } from "@/shared/lib/format.ts";
import { viewNotice } from "@/features/graph/lib/view-notice.ts";
import { loadProjectConfig, loadProjectSpec } from "@/app/runners/project/load-project.ts";
import { roleProvider } from "@/app/runners/scan/role-provider.ts";
import { specAtRef } from "@/app/runners/view/spec-at-ref.ts";
import { withBusy } from "@/app/runners/home/with-busy.ts";
import { runPlanAgent } from "./plan-agent.ts";
import { createPlanProposals } from "./plan-proposals.ts";
import { openPlanRecord } from "./plan-record.ts";
import { printTaskPrompts } from "./print-task-prompts.ts";
import { latestPlanned } from "./stored-plan.ts";

export type PlanArgs = { print?: boolean; fix?: boolean };

/** What the code has to move to: the spec before and after the change, and where the change came from. */
export type PlanRequest = {
  before: Spec;
  after: Spec;
  patch?: Patch;
  proposalId?: string;
};

export type PlanOutcome = { exitCode: number; migration?: Migration };

const requireFacts = (ctx: CliContext, paths: ProjectPaths, config: ArchConfig) => {
  const facts = readFacts(paths.factsPath);
  if (facts.kind !== "ok") {
    throw new CliError("arch: planning needs arch/facts.json", {
      hint: `${viewNotice(facts, undefined) ?? ""} Run arch scan first.`.trim(),
    });
  }
  const notice = viewNotice(
    facts,
    checkFreshness(facts.facts, readProjectSources(paths.root, config).files),
  );
  if (notice) ctx.err(`${notice}\n`);
  return facts.facts;
};

const nothingToMigrate = (existing: number): string =>
  existing === 0
    ? "Nothing to migrate: the code already matches the spec.\n"
    : `Nothing to migrate: the change breaks no new rule. ${plural(existing, "violation")} were there before; plan them with arch plan --fix.\n`;

const headSha = (root: string): string => {
  const head = git(root, ["rev-parse", "HEAD"]);
  if (!head.ok) {
    throw new CliError("arch: a migration needs a git repository with a commit", {
      hint: head.message,
    });
  }
  return head.stdout;
};

/** Asks the plan role for tasks that bring the code to `request.after`, and keeps the plan as a planned migration. */
export const planMigration = async (
  ctx: CliContext,
  paths: ProjectPaths,
  config: ArchConfig,
  request: PlanRequest,
  args: PlanArgs = {},
): Promise<PlanOutcome> => {
  const facts = requireFacts(ctx, paths, config);
  const { before, after } = request;
  const changed = specImpact({ before, after, facts, unmapped: config.unmapped });
  const result = checkRules({ spec: after, facts, unmapped: config.unmapped });
  const impact = args.fix ? withExistingViolations(changed, result.violations) : changed;
  const operations = diffToOperations({
    before,
    after,
    impact,
    facts,
    ...(request.patch ? { patch: request.patch } : {}),
  });
  if (operations.length === 0 && impact.violations.added.length === 0) {
    ctx.out(
      nothingToMigrate(
        result.violations.filter((violation) => violation.severity === "error").length,
      ),
    );
    return { exitCode: EXIT.ok };
  }
  const prompt = buildPlanPrompt({ operations, impact });
  if (args.print) {
    ctx.out(`${PLAN_SYSTEM_PROMPT}\n\n${prompt}`);
    return { exitCode: EXIT.ok };
  }
  const working = await loadProjectSpec(paths);
  const planner = roleProvider(ctx, "plan", config);
  const proposals = createPlanProposals({
    after,
    impact,
    knownFiles: Object.keys(facts.files),
  });
  const record = openPlanRecord(paths.root, ctx.now);
  try {
    const runId = await record.run(planner);
    const agent = await withBusy(
      ctx,
      `Planning ${plural(operations.length, "operation")} with ${planner.name}`,
      (busy) =>
        runPlanAgent(busy, {
          profile: planner,
          root: paths.root,
          spec: after,
          prompt,
          result,
          proposals,
        }),
    );
    const accepted = proposals.accepted();
    await record.finish(runId, agent, accepted !== undefined);
    if (!accepted) {
      throw new CliError(
        `arch: the plan agent did not submit a valid plan after ${plural(proposals.attempts(), "attempt")}`,
        {
          hint:
            proposals.lastIssues().length > 0
              ? `Last problems:\n- ${proposals.lastIssues().join("\n- ")}`
              : (agent.errors[0] ?? "Try again, or edit the spec so the change is smaller."),
        },
      );
    }
    const byId = new Map(accepted.plan.tasks.map((task) => [task.id, task]));
    const migration = await record.plan(
      {
        // stored in the order they run, so a task that others wait for comes first however it was listed
        plan: { tasks: accepted.order.map((id) => byId.get(id)!) },
        branchPrefix: config.migrate.branchPrefix,
        baseSha: headSha(paths.root),
        ...(request.proposalId ? { proposalId: request.proposalId } : {}),
        stageSpec: async (path) => {
          if (!isDeepStrictEqual(working, after)) await writeSpecFile(path, working, after);
        },
      },
      paths.specPath,
    );
    const c = colors(ctx.color);
    const tasks = byId;
    ctx.out(
      `${c.green("✓")} Planned ${plural(tasks.size, "task")} on branch ${migration.branch}\n${accepted.order
        .map((id) => {
          const task = tasks.get(id)!;
          const waits = task.dependsOn.length > 0 ? `  (after ${task.dependsOn.join(", ")})` : "";
          return `  ${task.id}  ${task.title}${waits}`;
        })
        .join("\n")}\n`,
    );
    return { exitCode: EXIT.ok, migration };
  } finally {
    record.close();
  }
};

/** `arch plan`: the spec at HEAD against the spec in the working copy. */
export const runPlanCommand = async (ctx: CliContext, args: PlanArgs): Promise<number> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const stored = args.print ? await latestPlanned(paths.root) : undefined;
  if (stored) {
    await printTaskPrompts(ctx, paths, stored);
    return EXIT.ok;
  }
  const after = await loadProjectSpec(paths);
  const base = await specAtRef(paths.root, "HEAD");
  if (!base.ok && !args.fix) {
    throw new CliError("arch: cannot compare arch/spec.js with HEAD", { hint: base.reason });
  }
  const before = base.ok ? base.spec : after;
  if (!args.fix && isDeepStrictEqual(before, after)) {
    ctx.out("Nothing to migrate: arch/spec.js is the same as at HEAD.\n");
    return EXIT.ok;
  }
  const planned = await planMigration(ctx, paths, config, { before, after }, args);
  if (planned.migration) ctx.out("Run arch migrate to start.\n");
  return planned.exitCode;
};
