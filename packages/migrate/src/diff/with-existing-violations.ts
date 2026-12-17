import { violationKey } from "@arch/rules";
import type { Impact, Violation } from "@arch/schema";

export const withExistingViolations = (
  impact: Impact,
  violations: readonly Violation[],
): Impact => {
  const added = new Set(impact.violations.added.map(violationKey));
  const existing = violations.filter(
    (violation) => violation.severity === "error" && !added.has(violationKey(violation)),
  );
  if (existing.length === 0) return impact;
  return {
    ...impact,
    specOnly: false,
    violations: { ...impact.violations, added: [...impact.violations.added, ...existing], kept: 0 },
    summary: `${impact.summary}; ${existing.length} existing ${existing.length === 1 ? "violation" : "violations"} to fix`,
  };
};
