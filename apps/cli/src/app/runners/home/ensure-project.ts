import { existsSync } from "node:fs";
import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import { findProjectRoot, projectPaths } from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { EXIT } from "@/shared/lib/errors.ts";
import { loadProjectConfig } from "@/app/runners/project/load-project.ts";
import { runInitCommand } from "@/app/runners/init/run-init.ts";
import { updateIndex } from "./update-index.ts";

export type ProjectReady =
  | { isReady: true; notice?: string }
  | { isReady: false; exitCode: number };

const needsIndex = async (ctx: CliContext): Promise<boolean> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const facts = readFacts(paths.factsPath);
  if (facts.kind !== "ok") return true;
  return checkFreshness(facts.facts, readProjectSources(paths.root, config).files).isStale;
};

export const ensureProject = async (ctx: CliContext): Promise<ProjectReady> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  if (!existsSync(paths.specPath)) {
    const isConfirmed = await ctx.prompter.confirm({
      message:
        "There is no arch/spec.js yet. Index the code and let the agent draft the architecture?",
      initialValue: true,
    });
    if (!isConfirmed) return { isReady: false, exitCode: EXIT.cancelled };
    const exitCode = await runInitCommand({ ...ctx, out: () => {} }, {});
    return exitCode === EXIT.ok ? { isReady: true } : { isReady: false, exitCode };
  }
  if (!(await needsIndex(ctx))) return { isReady: true };
  return { isReady: true, notice: await updateIndex(ctx) };
};
