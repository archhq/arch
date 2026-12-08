import type { Evidence, Impact, Patch, Violation } from "@arch/schema";
import { describeOp } from "@arch/spec";
import { plural } from "@/shared/lib/format.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";

export type EditRow = { key: string; text: string; color?: string };

const where = (evidence: Evidence): string =>
  evidence.kind === "edge"
    ? `${evidence.file}:${evidence.line}`
    : evidence.kind === "file"
      ? evidence.file
      : `arch/spec.js ${evidence.path}`;

const violationRows = (
  key: string,
  title: string,
  violations: readonly Violation[],
  color: string,
): EditRow[] =>
  violations.length === 0
    ? []
    : [
        { key: `${key}-title`, text: `${title} (${violations.length})`, color: theme.accent },
        ...violations.map((violation, index) => ({
          key: `${key}-${index}`,
          text: `  ${violation.rule}: ${violation.message}  ${where(violation.evidence[0]!)}`,
          color,
        })),
      ];

const moduleLines = (modules: Impact["modules"]): string[] =>
  [
    ["added", modules.added],
    ["removed", modules.removed],
    ["renamed", modules.renamed.map((entry) => `${entry.from} → ${entry.to}`)],
    ["moved", modules.moved.map((entry) => `${entry.name} ${entry.from} → ${entry.to}`)],
    ["with other dependencies", modules.depsChanged],
  ].flatMap(([label, names]) =>
    names!.length > 0 ? [`  ${label}: ${(names as string[]).join(", ")}`] : [],
  );

export const editReviewRows = (patch: Patch, impact: Impact, warning?: string): EditRow[] => [
  { key: "rationale", text: patch.rationale },
  { key: "gap-1", text: "" },
  {
    key: "ops-title",
    text: `Changes to arch/spec.js (${plural(patch.ops.length, "op")})`,
    color: theme.accent,
  },
  ...patch.ops.map((op, index) => ({
    key: `op-${index}`,
    text: `  ${index + 1}. ${describeOp(op)}`,
  })),
  { key: "gap-2", text: "" },
  { key: "impact", text: `Impact: ${impact.summary}`, color: theme.accent },
  ...violationRows(
    "added",
    `${glyphs.failed} New violations`,
    impact.violations.added,
    theme.error,
  ),
  ...violationRows("resolved", `${glyphs.done} Resolved`, impact.violations.resolved, theme.ok),
  ...(impact.files.length > 0
    ? [
        {
          key: "files-title",
          text: `Files to change (${impact.files.length})`,
          color: theme.accent,
        },
        ...impact.files.map((file) => ({
          key: `file-${file.file}`,
          text: `  ${file.file}  ${file.reasons.join("; ")}`,
        })),
      ]
    : []),
  ...(() => {
    const lines = moduleLines(impact.modules);
    return lines.length > 0
      ? [
          { key: "modules-title", text: "Modules", color: theme.accent },
          ...lines.map((text, index) => ({ key: `module-${index}`, text })),
        ]
      : [];
  })(),
  ...(warning
    ? [{ key: "warning", text: `${glyphs.warning} ${warning}`, color: theme.warning }]
    : []),
];
