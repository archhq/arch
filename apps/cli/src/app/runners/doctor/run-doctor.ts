import { accessSync, existsSync, constants, statSync } from "node:fs";
import { delimiter } from "node:path";
import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import { git } from "@arch/migrate";
import { findProjectRoot, loadConfig, loadSpec, projectPaths } from "@arch/spec";
import { loadProviders } from "@arch/store";
import {
  type DoctorProbes,
  doctorChecks,
  executablesOnPath,
} from "@/features/doctor/lib/doctor-checks.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { EXIT } from "@/shared/lib/errors.ts";

const isExecutable = (path: string): boolean => {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const projectProbes = async (ctx: CliContext): Promise<Pick<DoctorProbes, "spec" | "facts">> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const spec = await loadSpec(paths.specPath);
  const config = await loadConfig(paths.configPath);
  const specState = spec.ok ? "ok" : existsSync(paths.specPath) ? "invalid" : "missing";
  const facts = readFacts(paths.factsPath);
  if (facts.kind === "missing") return { spec: specState, facts: "missing" };
  if (facts.kind !== "ok" || !config.ok) return { spec: specState, facts: "invalid" };
  const freshness = checkFreshness(
    facts.facts,
    readProjectSources(paths.root, config.config).files,
  );
  return { spec: specState, facts: freshness.isStale ? "stale" : "fresh" };
};

const providerProbes = async (ctx: CliContext): Promise<DoctorProbes["providers"]> => {
  const file = loadProviders(ctx.paths);
  const result: DoctorProbes["providers"] = [];
  for (const provider of file?.providers.filter((entry) => entry.enabled) ?? []) {
    const factory = ctx.registry.get(provider.type);
    const detected = factory
      ? await ctx.registry.create(provider, { env: ctx.env, tmpDir: ctx.paths.cache }).detect()
      : undefined;
    result.push({
      name: provider.name,
      isDefault: file?.default === provider.name,
      installed: Boolean(detected?.installed),
      ...(detected?.version ? { version: detected.version } : {}),
    });
  }
  return result;
};

/** `arch doctor`: what could keep arch from working here, each with what to do. Exit 1 when something must be fixed. */
export const runDoctorCommand = async (ctx: CliContext): Promise<number> => {
  const root = findProjectRoot(ctx.cwd);
  const version = git(ctx.cwd, ["--version"], ctx.env);
  const inside = git(ctx.cwd, ["rev-parse", "--is-inside-work-tree"], ctx.env);
  const ignored = git(root, ["check-ignore", "-q", ".arch/x"], ctx.env);
  const insideRepo = inside.ok && inside.stdout === "true";
  const probes: DoctorProbes = {
    nodeVersion: process.version,
    archOnPath: executablesOnPath("arch", ctx.env.PATH ?? "", delimiter, isExecutable),
    gitVersion: version.ok ? version.stdout.replace(/^git version /, "git ") : undefined,
    insideRepo,
    providers: await providerProbes(ctx),
    isArchIgnored: insideRepo ? ignored.ok : undefined,
    ...(await projectProbes(ctx)),
  };
  const c = colors(ctx.color);
  const marks = { ok: c.green("✓"), warn: c.yellow("!"), fail: c.red("✗") };
  const checks = doctorChecks(probes);
  ctx.out(
    `${checks
      .map(
        (check) =>
          `${marks[check.level]} ${check.name.padEnd(9)} ${check.message}${check.hint ? `\n  ${c.dim(check.hint)}` : ""}`,
      )
      .join("\n")}\n`,
  );
  return checks.some((check) => check.level === "fail") ? EXIT.error : EXIT.ok;
};
