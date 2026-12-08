import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import {
  type CheckReport,
  SCAN_HINT,
  CHECK_EXIT,
  checkRules,
  invalidReport,
  rulesReport,
  staleReport,
} from "@arch/rules";
import {
  type SpecIssue,
  findProjectRoot,
  formatSpecIssue,
  loadConfig,
  loadSpec,
  projectPaths,
} from "@arch/spec";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { formatCheckGithub } from "@/features/check/lib/format-check-github.ts";
import { formatCheckText } from "@/features/check/lib/format-check-text.ts";

export const CHECK_FORMATS = ["text", "json", "github"] as const;
export type CheckFormat = (typeof CHECK_FORMATS)[number];
export type CheckArgs = { json?: boolean; format?: string };

const SPEC_HINT = "Fix arch/spec.js; arch check validates it before anything else.";
const CONFIG_HINT = "Fix arch/arch.config.js.";

const prefixed = (file: string, issues: readonly SpecIssue[]): string[] =>
  issues.map((issue) => `${file}: ${formatSpecIssue(issue)}`);

const isCheckFormat = (format: string): format is CheckFormat =>
  (CHECK_FORMATS as readonly string[]).includes(format);

export const checkFormat = (args: CheckArgs): CheckFormat => {
  if (args.json) return "json";
  const format = args.format ?? "text";
  if (isCheckFormat(format)) return format;
  throw new CliError(`arch: unknown format "${format}"`, {
    exitCode: CHECK_EXIT.invalid,
    hint: `Use one of: ${CHECK_FORMATS.join(", ")}.`,
  });
};

export const buildCheckReport = async (cwd: string): Promise<CheckReport> => {
  const paths = projectPaths(findProjectRoot(cwd));
  const config = await loadConfig(paths.configPath);
  if (!config.ok) return invalidReport(prefixed("arch/arch.config.js", config.issues), CONFIG_HINT);
  const spec = await loadSpec(paths.specPath);
  if (!spec.ok) return invalidReport(prefixed("arch/spec.js", spec.issues), SPEC_HINT);
  const facts = readFacts(paths.factsPath);
  if (facts.kind === "missing") return invalidReport(["arch/facts.json is missing"], SCAN_HINT);
  if (facts.kind === "invalid")
    return invalidReport([`arch/facts.json is invalid: ${facts.message}`], SCAN_HINT);
  const freshness = checkFreshness(
    facts.facts,
    readProjectSources(paths.root, config.config).files,
  );
  if (freshness.isStale) return staleReport(freshness);
  return rulesReport(
    checkRules({ spec: spec.spec, facts: facts.facts, unmapped: config.config.unmapped }),
  );
};

const RENDERERS: Record<CheckFormat, (report: CheckReport, ctx: CliContext) => string> = {
  json: (report) => `${JSON.stringify(report, null, 2)}\n`,
  github: (report) => formatCheckGithub(report),
  text: (report, ctx) => formatCheckText(report, colors(ctx.color)),
};

const render = (report: CheckReport, format: CheckFormat, ctx: CliContext): string =>
  RENDERERS[format](report, ctx);

export const runCheckCommand = async (ctx: CliContext, args: CheckArgs): Promise<number> => {
  const format = checkFormat(args);
  let report: CheckReport;
  try {
    report = await buildCheckReport(ctx.cwd);
  } catch (error) {
    throw new CliError(`arch: internal error: ${(error as Error).message}`, {
      exitCode: CHECK_EXIT.internal,
      hint: "This is a bug in arch; run again with ARCH_DEBUG=1 and report the output.",
    });
  }
  ctx.out(render(report, format, ctx));
  return report.exitCode;
};
