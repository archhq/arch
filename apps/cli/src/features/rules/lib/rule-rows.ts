import type { Evidence, Violation } from "@arch/schema";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import type { PanelRow } from "@/shared/lib/panel-row.ts";
import { plural } from "@/shared/lib/format.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { specLine } from "./spec-line.ts";

export const SPEC_FILE = "arch/spec.js";

const targetOf = (evidence: Evidence, specSource: string): EditorTarget => {
  if (evidence.kind === "edge") return { file: evidence.file, line: evidence.line };
  if (evidence.kind === "file") return { file: evidence.file, line: 1 };
  return { file: SPEC_FILE, line: specLine(specSource, evidence.path) };
};

const describe = (evidence: Evidence): string => {
  if (evidence.kind === "edge") return `${evidence.file}:${evidence.line}  ${evidence.text.trim()}`;
  if (evidence.kind === "file") return evidence.file;
  return `${SPEC_FILE} ${evidence.path}`;
};

const violationRows = (violation: Violation, specSource: string): PanelRow[] => {
  const mark = violation.severity === "error" ? glyphs.failed : glyphs.warning;
  const color = violation.severity === "error" ? theme.error : theme.warning;
  return [
    { key: `violation-${violation.id}`, text: `  ${mark} ${violation.message}`, color },
    { key: `why-${violation.id}`, text: `    why: ${violation.why}`, color: theme.muted },
    ...violation.evidence.map((evidence, index) => ({
      key: `evidence-${violation.id}-${index}`,
      text: `    ${describe(evidence)}`,
      target: targetOf(evidence, specSource),
    })),
  ];
};

export const ruleRows = (violations: readonly Violation[], specSource: string): PanelRow[] => {
  const rules = [...new Set(violations.map((violation) => violation.rule))];
  return rules.flatMap((rule) => {
    const own = violations.filter((violation) => violation.rule === rule);
    return [
      { key: `rule-${rule}`, text: `${rule} (${plural(own.length, "violation")})`, bold: true },
      ...own.flatMap((violation) => violationRows(violation, specSource)),
    ];
  });
};
