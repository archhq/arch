import type { Violation } from "@arch/schema";
import type { RulesResult } from "./check-rules.ts";

export const CHECK_EXIT = { clean: 0, violations: 1, invalid: 2, internal: 3 } as const;

export type StaleFiles = { changed: string[]; added: string[]; deleted: string[] };

export type CheckReport =
  | { status: "invalid"; exitCode: 2; problems: string[]; hint: string }
  | { status: "stale"; exitCode: 2; stale: StaleFiles; hint: string }
  | {
      status: "clean" | "violations";
      exitCode: 0 | 1;
      errors: number;
      warnings: number;
      violations: Violation[];
      mapping: { unmapped: number; overlaps: number };
    };

export const SCAN_HINT = "Run `arch scan` to update arch/facts.json, then commit it.";

export const invalidReport = (problems: string[], hint: string): CheckReport => ({
  status: "invalid",
  exitCode: CHECK_EXIT.invalid,
  problems,
  hint,
});

export const staleReport = (stale: StaleFiles): CheckReport => ({
  status: "stale",
  exitCode: CHECK_EXIT.invalid,
  stale: { changed: stale.changed, added: stale.added, deleted: stale.deleted },
  hint: SCAN_HINT,
});

export const rulesReport = (result: RulesResult): CheckReport => {
  const errors = result.violations.filter((violation) => violation.severity === "error").length;
  return {
    status: errors > 0 ? "violations" : "clean",
    exitCode: errors > 0 ? CHECK_EXIT.violations : CHECK_EXIT.clean,
    errors,
    warnings: result.violations.length - errors,
    violations: result.violations,
    mapping: {
      unmapped: result.mapping.unmapped.files.length,
      overlaps: result.mapping.overlaps.length,
    },
  };
};
