import { buildTaskPrompt } from "@arch/migrate";
import { readFacts } from "@arch/facts";
import { type ProjectPaths, loadSpec } from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { stagedSpecPath } from "./plan-record.ts";
import type { StoredPlan } from "./stored-plan.ts";

/** What the migrate role will be asked, task by task, for a plan that is already stored. */
export const printTaskPrompts = async (
  ctx: CliContext,
  paths: ProjectPaths,
  stored: StoredPlan,
): Promise<void> => {
  const facts = readFacts(paths.factsPath);
  if (facts.kind !== "ok") throw new CliError("arch: printing prompts needs arch/facts.json");
  const staged = await loadSpec(stagedSpecPath(paths.root, stored.migration.id));
  if (!staged.ok) {
    throw new CliError("arch: the spec staged for this migration is missing or invalid", {
      hint: "Run arch plan again.",
    });
  }
  ctx.out(`Migration on branch ${stored.migration.branch}\n`);
  stored.tasks.forEach((task, index) => {
    ctx.out(
      `\n===== ${task.key}: ${task.title} =====\n${buildTaskPrompt({
        spec: staged.spec,
        facts: facts.facts,
        task: {
          id: task.key,
          title: task.title,
          goal: task.goal,
          ruleIds: task.ruleIds,
          resolves: task.resolves,
          files: task.files,
          dependsOn: task.dependsOn,
        },
        position: index + 1,
        total: stored.tasks.length,
      })}`,
    );
  });
};
