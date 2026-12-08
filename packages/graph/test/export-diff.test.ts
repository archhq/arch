import { Spec } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { diffViews, exportFiles, moduleD2, moduleMermaid } from "../src/index.ts";
import { graphOf, pokerSpec } from "./fixtures.ts";

const views = diffViews(
  graphOf(pokerSpec),
  graphOf(
    Spec.parse({
      ...pokerSpec,
      modules: {
        ...pokerSpec.modules,
        bots: { layer: "application", path: "src/app/bots", deps: ["lobby"] },
      },
    }),
  ),
);

describe("exports with diff marks", () => {
  it("adds classes and link colors to Mermaid", () => {
    const text = moduleMermaid(views.together.graph, views.together.styles);

    expect(text).toContain("  classDef added stroke:#1f8a3b,stroke-width:3px");
    expect(text).toContain("  classDef kept stroke:#999999,color:#999999");
    expect(text).toContain("  class m_bots added");
    expect(text).toMatch(/linkStyle \d+ stroke:#1f8a3b,stroke-width:2px/);
  });

  it("adds stroke styles to D2", () => {
    const text = moduleD2(views.together.graph, views.together.styles);

    expect(text).toContain(
      '  bots: "bots" {\n    style.stroke: "#1f8a3b"\n    style.stroke-width: 3\n  }',
    );
    expect(text).toContain(
      'application.bots -> application.lobby {\n  style.stroke: "#1f8a3b"\n  style.stroke-width: 2\n}',
    );
  });

  it("draws the flows from another graph than the marked modules", () => {
    const files = exportFiles(
      views.together.graph,
      "mermaid",
      views.together.styles,
      graphOf(pokerSpec),
    );

    expect(files.map((file) => file.path)).toEqual(["modules.mmd", "flows/playerAction.mmd"]);
    expect(files[0]!.content).toContain("class m_bots added");
  });
});
