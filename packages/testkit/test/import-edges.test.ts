import { describe, expect, it } from "vitest";
import { discordPokerRepo, importEdgesOf, withDeliberateViolation } from "../src/index.ts";

describe("importEdgesOf", () => {
  it("finds relative and package imports with their line and symbols", () => {
    const edges = importEdgesOf(
      "src/app/lobby/lobby.ts",
      discordPokerRepo["src/app/lobby/lobby.ts"]!,
    );

    expect(edges).toEqual([
      {
        line: 1,
        kind: "import",
        to: "src/domain/poker/contracts.ts",
        symbols: ["GameEngine", "TableRepo"],
        text: 'import type { GameEngine, TableRepo } from "../../domain/poker/contracts.ts";',
      },
    ]);
    expect(importEdgesOf("a.ts", 'import x from "lib";\nimport "side";\nconst y = 1;')).toEqual([
      { line: 1, kind: "import", to: "external:lib", symbols: ["x"], text: 'import x from "lib";' },
    ]);
  });

  it("adds the deliberate violation as an import of storage in the domain", () => {
    const engine = withDeliberateViolation(discordPokerRepo)["src/domain/poker/engine.ts"]!;

    expect(
      importEdgesOf("src/domain/poker/engine.ts", engine).map((edge) => [edge.line, edge.to]),
    ).toEqual([
      [1, "src/domain/poker/contracts.ts"],
      [2, "src/domain/poker/deck.ts"],
      [3, "src/infra/storage/table-repo.ts"],
    ]);
    expect(engine).toContain('void createTableRepo(":memory:").save(table);');
  });
});
