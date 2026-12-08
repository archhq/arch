import type { CheckReport } from "@arch/rules";
import type { Evidence, Violation } from "@arch/schema";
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

const locationOf = (evidence: Evidence): Pick<Annotation, "file" | "line"> => {
  switch (evidence.kind) {
    case "edge":
      return { file: evidence.file, line: evidence.line };
    case "file":
      return { file: evidence.file };
    case "spec":
      return { file: SPEC_FILE };
  }
};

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

export const formatCheckGithub = (report: CheckReport): string => {
  switch (report.status) {
    case "invalid":
      return `${report.problems
        .map((problem) =>
          annotation({
            level: "error",
            title: "arch: invalid project",
            message: `${problem}. ${report.hint}`,
          }),
        )
        .join("\n")}\n`;
    case "stale": {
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
    }
    case "clean":
    case "violations": {
      const lines = report.violations.flatMap(violationAnnotations);
      const summary = `arch: ${plural(report.errors, "violation")}, ${plural(report.warnings, "warning")}`;
      return `${[...lines, summary].join("\n")}\n`;
    }
  }
};
