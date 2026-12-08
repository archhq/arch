import { type RulesResult, moduleEdges } from "@arch/rules";
import type { Spec } from "@arch/schema";
import { plural } from "@/shared/lib/format.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";

export type ReviewRow = { key: string; text: string; color?: string };

const MAX_LISTED_VIOLATIONS = 8;

const fileCounts = (result: RulesResult): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const module of Object.values(result.files.moduleOf))
    counts.set(module, (counts.get(module) ?? 0) + 1);
  return counts;
};

const moduleRows = (spec: Spec, result: RulesResult): ReviewRow[] => {
  const counts = fileCounts(result);
  const uses = moduleEdges(result.graph);
  return spec.layers.order.flatMap((layer) => [
    { key: `layer-${layer}`, text: layer, color: theme.accent },
    ...Object.entries(spec.modules)
      .filter(([, module]) => module.layer === layer)
      .flatMap(([name, module]) => {
        const consumes =
          module.consumes.length > 0 ? `  consumes ${module.consumes.join(", ")}` : "";
        const targets = uses
          .filter((edge) => edge.from === name)
          .map((edge) => edge.to)
          .sort();
        return [
          {
            key: `module-${name}`,
            text: `  ${name}  ${module.path}  ${plural(counts.get(name) ?? 0, "file")}${consumes}`,
          },
          {
            key: `uses-${name}`,
            text: `    ${glyphs.arrow} ${targets.length > 0 ? targets.join(", ") : "(no dependencies)"}`,
            color: theme.muted,
          },
        ];
      }),
  ]);
};

const listRows = (spec: Spec): ReviewRow[] => {
  const contracts = Object.keys(spec.contracts);
  return [
    {
      key: "contracts",
      text: `contracts: ${contracts.length > 0 ? contracts.join(", ") : "none"}`,
    },
    {
      key: "rules",
      text: `rules: ${spec.rules.length > 0 ? spec.rules.map((rule) => rule.id).join(", ") : "none"}`,
    },
  ];
};

const violationRows = (result: RulesResult): ReviewRow[] => {
  const errors = result.violations.filter((violation) => violation.severity === "error");
  const warnings = result.violations.length - errors.length;
  const summary =
    errors.length === 0
      ? {
          key: "check",
          text: `${glyphs.done} passes on the current code (${plural(warnings, "warning")})`,
          color: theme.ok,
        }
      : {
          key: "check",
          text: `${glyphs.failed} ${plural(errors.length, "violation")} on the current code (${plural(warnings, "warning")})`,
          color: theme.error,
        };
  return [
    summary,
    ...errors.slice(0, MAX_LISTED_VIOLATIONS).map((violation) => ({
      key: `violation-${violation.id}`,
      text: `  ${violation.message}`,
      color: theme.error,
    })),
  ];
};

export const reviewRows = (spec: Spec, result: RulesResult): ReviewRow[] => [
  {
    key: "title",
    text: `${spec.name}: ${plural(spec.layers.order.length, "layer")}, ${plural(Object.keys(spec.modules).length, "module")}, ${plural(Object.keys(spec.contracts).length, "contract")}, ${plural(spec.rules.length, "rule")}`,
  },
  ...violationRows(result),
  ...moduleRows(spec, result),
  ...listRows(spec),
];
