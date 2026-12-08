import { describe, expect, it } from "vitest";
import {
  CHECK_EXIT,
  SCAN_HINT,
  checkRules,
  invalidReport,
  rulesReport,
  staleReport,
} from "../src/index.ts";
import { factsOf, pokerSpec } from "./fixture.ts";

describe("check reports", () => {
  it("exits 0 with warnings only and 1 with an error", () => {
    const clean = rulesReport(
      checkRules({ spec: pokerSpec(), facts: factsOf([], ["README.md"]), unmapped: "warn" }),
    );
    const broken = rulesReport(
      checkRules({
        spec: pokerSpec(),
        facts: factsOf([{ from: "src/domain/poker/a.ts", to: "src/infra/storage/b.ts" }]),
        unmapped: "warn",
      }),
    );

    expect(clean).toMatchObject({
      status: "clean",
      exitCode: 0,
      errors: 0,
      warnings: 1,
      mapping: { unmapped: 1, overlaps: 0 },
    });
    expect(broken).toMatchObject({ status: "violations", exitCode: 1, errors: 1, warnings: 0 });
  });

  it("exits 2 for stale facts and an invalid project, with a hint", () => {
    expect(staleReport({ changed: ["a.ts"], added: [], deleted: [] })).toEqual({
      status: "stale",
      exitCode: CHECK_EXIT.invalid,
      stale: { changed: ["a.ts"], added: [], deleted: [] },
      hint: SCAN_HINT,
    });
    expect(invalidReport(["bad"], "fix it")).toEqual({
      status: "invalid",
      exitCode: 2,
      problems: ["bad"],
      hint: "fix it",
    });
  });
});
