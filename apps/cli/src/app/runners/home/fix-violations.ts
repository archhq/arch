import { findProjectRoot, projectPaths } from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { EXIT } from "@/shared/lib/errors.ts";
import { loadProjectConfig, loadProjectSpec } from "@/app/runners/project/load-project.ts";
import { runMigrateCommand } from "@/app/runners/migrate/run-migrate.ts";
import { confirmStart } from "@/app/runners/plan/confirm-start.ts";
import { planMigration } from "@/app/runners/plan/run-plan.ts";

export const fixViolations = async (ctx: CliContext): Promise<number> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const spec = await loadProjectSpec(paths);
  if (!(await confirmStart(ctx, paths.root))) return EXIT.cancelled;
  const planned = await planMigration(
    ctx,
    paths,
    config,
    { before: spec, after: spec },
    { fix: true },
  );
  if (planned.exitCode !== EXIT.ok || !planned.migration) return planned.exitCode;
  return runMigrateCommand(ctx, {});
};
