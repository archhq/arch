import type { CheckReport } from "@arch/rules";
import { type Cases, type Evidence, type Violation, match } from "@arch/schema";
import { plural } from "@/shared/lib/format.ts";

const MAX_ANNOTATIONS_PER_VIOLATION = 10;
const SPEC_FILE = "arch/spec.js";

const escapeData = (text: string): string =>
  text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

const escapeProperty = (text: string): string =>
  escapeData(text).replaceAll(":", "%3A").replaceAll(",", "%2C");

type Annotation = {
  level: "error" | "warning";
  title: string;
  message: string;
  file?: string;
  line?: number;
};

export const annotation = ({ level, title, message, file, line }: Annotation): string => {
  const location = [
    ...(file === undefined ? [] : [`file=${escapeProperty(file)}`]),
    ...(line === undefined ? [] : [`line=${line}`]),
  ];
  const properties = [...location, `title=${escapeProperty(title)}`].join(",");
  return `::${level} ${properties}::${escapeData(message)}`;
};

type Location = Pick<Annotation, "file" | "line">;

const LOCATIONS: Cases<"kind", Evidence, Location> = {
  edge: (evidence) => ({ file: evidence.file, line: evidence.line }),
  file: (evidence) => ({ file: evidence.file }),
  spec: () => ({ file: SPEC_FILE }),
};

const locationOf = (evidence: Evidence): Location => match(evidence, "kind", LOCATIONS);

const violationAnnotations = (violation: Violation): string[] => {
  const located = new Map(
    violation.evidence.map((evidence) => {
      const location = locationOf(evidence);
      return [`${location.file}:${location.line}`, location] as const;
    }),
  );
  const spec = violation.evidence.flatMap((evidence) =>
    evidence.kind === "spec" ? [evidence.path] : [],
  );
  const where = spec.length > 0 ? ` (${spec.join(", ")})` : "";
  return [...located.values()].slice(0, MAX_ANNOTATIONS_PER_VIOLATION).map((location) =>
    annotation({
      level: violation.severity,
      title: `arch ${violation.rule}`,
      message: `${violation.message}${where}. Why: ${violation.why}`,
      ...location,
    }),
  );
};

const ruleLines = (report: Extract<CheckReport, { violations: unknown }>): string => {
  const lines = report.violations.flatMap(violationAnnotations);
  const summary = `arch: ${plural(report.errors, "violation")}, ${plural(report.warnings, "warning")}`;
  return `${[...lines, summary].join("\n")}\n`;
};

const GITHUB_OUTPUT: Cases<"status", CheckReport, string> = {
  invalid: (report) =>
    `${report.problems
      .map((problem) =>
        annotation({
          level: "error",
          title: "arch: invalid project",
          message: `${problem}. ${report.hint}`,
        }),
      )
      .join("\n")}\n`,
  stale: (report) => {
    const files = [...report.stale.changed, ...report.stale.added, ...report.stale.deleted];
    const lines = files.map((file) =>
      annotation({
        level: "error",
        title: "arch: stale facts",
        message: `changed since the last arch scan. ${report.hint}`,
        file,
      }),
    );
    return `${[...lines, `arch: facts are stale for ${plural(files.length, "file")}. ${report.hint}`].join("\n")}\n`;
  },
  clean: ruleLines,
  violations: ruleLines,
};

export const formatCheckGithub = (report: CheckReport): string =>
  match(report, "status", GITHUB_OUTPUT);
