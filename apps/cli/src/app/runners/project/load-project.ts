import { existsSync } from "node:fs";
import type { ArchConfig, Spec } from "@arch/schema";
import {
  type ProjectPaths,
  type SpecIssue,
  findProjectRoot,
  formatSpecIssue,
  loadConfig,
  loadSpec,
  projectPaths,
} from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";

export const INVALID_PROJECT_EXIT = 2;

export type Project = { paths: ProjectPaths; spec: Spec | undefined; config: ArchConfig };

const invalid = (what: string, issues: readonly SpecIssue[]): CliError =>
  new CliError(`arch: ${what} is invalid:\n- ${issues.map(formatSpecIssue).join("\n- ")}`, {
    exitCode: INVALID_PROJECT_EXIT,
  });

export const loadProjectConfig = async (paths: ProjectPaths): Promise<ArchConfig> => {
  const config = await loadConfig(paths.configPath);
  if (!config.ok) throw invalid("arch/arch.config.js", config.issues);
  return config.config;
};

export const loadProjectSpec = async (paths: ProjectPaths): Promise<Spec> => {
  const spec = await loadSpec(paths.specPath);
  if (!spec.ok) throw invalid("arch/spec.js", spec.issues);
  return spec.spec;
};

export const loadProject = async (
  ctx: CliContext,
  options: { isSpecRequired: boolean },
): Promise<Project> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const hasSpec = existsSync(paths.specPath);
  if (!hasSpec && !options.isSpecRequired) return { paths, spec: undefined, config };
  return { paths, spec: await loadProjectSpec(paths), config };
};
