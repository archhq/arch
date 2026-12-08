import type { CheckReport } from "@arch/rules";
import { type Cases, type Violation, match } from "@arch/schema";
import type { Colors } from "@/shared/lib/colors.ts";
import { plural } from "@/shared/lib/format.ts";
import { describeEvidence } from "./describe-evidence.ts";

const MAX_EVIDENCE = 5;
const MAX_STALE = 20;

const violationLines = (violation: Violation, c: Colors): string[] => {
  const mark = violation.severity === "error" ? c.red("✗") : c.yellow("!");
  const shown = violation.evidence
    .slice(0, MAX_EVIDENCE)
    .map((evidence) => `    ${describeEvidence(evidence)}`);
  const more = violation.evidence.length - shown.length;
  return [
    `  ${mark} ${violation.message}`,
    c.dim(`    why: ${violation.why}`),
    ...shown,
    ...(more > 0 ? [c.dim(`    … and ${more} more`)] : []),
  ];
};

const groupedLines = (violations: readonly Violation[], c: Colors): string[] => {
  const rules = [...new Set(violations.map((violation) => violation.rule))];
  return rules.flatMap((rule) => [
    c.bold(rule),
    ...violations
      .filter((violation) => violation.rule === rule)
      .flatMap((violation) => violationLines(violation, c)),
  ]);
};

const staleLines = (stale: Extract<CheckReport, { status: "stale" }>["stale"]): string[] => {
  const files = [
    ...stale.changed.map((file) => `  changed  ${file}`),
    ...stale.added.map((file) => `  new      ${file}`),
    ...stale.deleted.map((file) => `  deleted  ${file}`),
  ];
  const more = files.length - MAX_STALE;
  return [...files.slice(0, MAX_STALE), ...(more > 0 ? [`  … and ${more} more`] : [])];
};

const ruleLines = (report: Extract<CheckReport, { violations: unknown }>, c: Colors): string => {
  const warnings = report.warnings > 0 ? ` · ${plural(report.warnings, "warning")}` : "";
  const summary =
    report.status === "clean"
      ? c.green(`✓ No violations${warnings}`)
      : c.red(`✗ ${plural(report.errors, "violation")}${warnings}`);
  return `${[...groupedLines(report.violations, c), summary].join("\n")}\n`;
};

const textOutput = (c: Colors): Cases<"status", CheckReport, string> => ({
  invalid: (report) =>
    `${[c.red("✗ arch check cannot run:"), ...report.problems.map((problem) => `  - ${problem}`), report.hint].join("\n")}\n`,
  stale: (report) => {
    const { changed, added, deleted } = report.stale;
    const title = `✗ arch/facts.json is stale: ${changed.length} changed, ${added.length} new, ${deleted.length} deleted`;
    return `${[c.red(title), ...staleLines(report.stale), report.hint].join("\n")}\n`;
  },
  clean: (report) => ruleLines(report, c),
  violations: (report) => ruleLines(report, c),
});

export const formatCheckText = (report: CheckReport, c: Colors): string =>
  match(report, "status", textOutput(c));
