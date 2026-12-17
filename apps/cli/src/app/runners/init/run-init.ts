import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  buildInitPrompt,
  summarizeFolderDependencies,
  summarizeTree,
  writeFacts,
} from "@arch/facts";
import { type RulesResult, checkRules } from "@arch/rules";
import type { ArchConfig, Facts, Spec } from "@arch/schema";
import {
  type ProjectPaths,
  findProjectRoot,
  formatDataSource,
  loadSpec,
  projectPaths,
} from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { reviewRows } from "@/features/init/lib/review-rows.ts";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { formatScanSummary } from "@/features/scan/lib/format-scan-summary.ts";
import { loadProjectConfig } from "@/app/runners/project/load-project.ts";
import { roleProvider } from "@/app/runners/scan/role-provider.ts";
import { scanWithProgress } from "@/app/runners/scan/run-scan.ts";
import { withBusy } from "@/app/runners/home/with-busy.ts";
import { draftSpec } from "./draft-spec.ts";

export type InitArgs = { yes?: boolean; force?: boolean };

const STARTER_CONFIG = { scan: { include: ["**"], exclude: [] }, unmapped: "warn" };
const STATE_IGNORE = ".arch/";

const scanForInit = async (
  ctx: CliContext,
  paths: ProjectPaths,
  config: ArchConfig,
): Promise<Facts> => {
  const { facts, report } = await scanWithProgress(ctx, { paths, spec: undefined, config }, {});
  writeFacts(paths.factsPath, facts);
  ctx.err(formatScanSummary(report, relative(ctx.cwd, paths.factsPath), colors(ctx.color)));
  return facts;
};

const decide = async (
  ctx: CliContext,
  spec: Spec,
  result: RulesResult,
  args: InitArgs,
): Promise<ReviewDecision | undefined> => {
  if (ctx.interactive) {
    const { launchInitReview } = await import("@/app/runners/init/launch-init-review.tsx");
    return launchInitReview(spec, result);
  }
  ctx.out(
    `${reviewRows(spec, result)
      .map((row) => row.text)
      .join("\n")}\n`,
  );
  return args.yes ? { kind: "write" } : undefined;
};

const ignoreState = (root: string): void => {
  const gitignore = join(root, ".gitignore");
  if (!existsSync(gitignore)) return;
  const text = readFileSync(gitignore, "utf8");
  if (text.split(/\r?\n/).some((line) => line.trim() === STATE_IGNORE || line.trim() === ".arch"))
    return;
  appendFileSync(gitignore, `${text.endsWith("\n") || text === "" ? "" : "\n"}${STATE_IGNORE}\n`);
};

const writeProject = async (paths: ProjectPaths, spec: Spec): Promise<void> => {
  writeFileSync(paths.specPath, formatDataSource(spec));
  if (!existsSync(paths.configPath))
    writeFileSync(paths.configPath, formatDataSource(STARTER_CONFIG));
  ignoreState(paths.root);
  const loaded = await loadSpec(paths.specPath);
  if (!loaded.ok)
    throw new CliError("arch: the written arch/spec.js does not load back", { exitCode: 3 });
};

export const runInitCommand = async (ctx: CliContext, args: InitArgs): Promise<number> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  if (existsSync(paths.specPath) && !args.force) {
    throw new CliError("arch: arch/spec.js already exists", {
      hint: "Edit it by hand, or run arch init --force to draft a new one.",
    });
  }
  const config = await loadProjectConfig(paths);
  const editor = roleProvider(ctx, "edit", config);
  const facts = await scanForInit(ctx, paths, config);
  const files = Object.keys(facts.files);
  const base = { tree: summarizeTree(files), dependencies: summarizeFolderDependencies(facts) };
  let spec = await withBusy(ctx, `Drafting the spec with ${editor.name}`, (busy) =>
    draftSpec(busy, {
      profile: editor,
      root: paths.root,
      files,
      prompt: buildInitPrompt(base),
    }),
  );
  for (;;) {
    const result = checkRules({ spec, facts, unmapped: config.unmapped });
    const decision = await decide(ctx, spec, result, args);
    if (decision === undefined) {
      ctx.err(
        "Nothing written. Run arch init --yes to write this draft, or arch init in a terminal to review it.\n",
      );
      return EXIT.error;
    }
    if (decision.kind === "discard") {
      ctx.err("Discarded; nothing written.\n");
      return EXIT.cancelled;
    }
    if (decision.kind === "write") break;
    const prompt = buildInitPrompt({
      ...base,
      draft: formatDataSource(spec),
      feedback: decision.feedback,
    });
    spec = await withBusy(ctx, `Refining the spec with ${editor.name}`, (busy) =>
      draftSpec(busy, { profile: editor, root: paths.root, files, prompt }),
    );
  }
  await writeProject(paths, spec);
  ctx.out(
    `${colors(ctx.color).green("✓")} Wrote arch/spec.js. Review it, commit arch/, then run arch check.\n`,
  );
  return EXIT.ok;
};
