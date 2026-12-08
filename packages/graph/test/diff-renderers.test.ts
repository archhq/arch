import { Spec } from "@arch/schema";
import { describe, expect, it } from "vitest";
import {
  DIFF_COLORS,
  type DiffViews,
  diffViews,
  graphSvg,
  moduleMermaid,
  paintLayout,
} from "../src/index.ts";
import { graphOf, pokerSpec } from "./fixtures.ts";

const after = Spec.parse({
  ...pokerSpec,
  modules: {
    ...Object.fromEntries(Object.entries(pokerSpec.modules).filter(([name]) => name !== "discord")),
    storage: { ...pokerSpec.modules.storage!, layer: "domain" },
    ws: { ...pokerSpec.modules.ws!, path: "src/net/ws" },
    bots: { layer: "application", path: "src/app/bots", deps: ["lobby"] },
  },
});
const views: DiffViews = diffViews(graphOf(pokerSpec), graphOf(after));
const { graph, layout, styles } = views.together;

type Marks = { modules: Record<string, string>; edges: Record<string, string> };

const modelMarks = (): Marks => ({
  modules: Object.fromEntries(graph.nodes.map((node) => [node.name, styles.box!(node)])),
  edges: Object.fromEntries(
    layout.routes.map((route) => [`${route.from}→${route.to}`, styles.line!(route.edge)]),
  ),
});

const terminalMarks = (): Marks => {
  const cells = paintLayout(layout, graph, styles);
  const modules: Record<string, string> = {};
  for (const row of cells)
    for (const cell of row) if (cell.box && !modules[cell.box]) modules[cell.box] = cell.style;
  const edges: Record<string, string> = {};
  for (const route of layout.routes) {
    const point = route.points[Math.floor(route.points.length / 2)]!;
    edges[`${route.from}→${route.to}`] = cells[point.y]![point.x]!.style;
  }
  return { modules, edges };
};

const pageMarks = (): Marks => {
  const svg = graphSvg(graph, layout, styles, "together");
  return {
    modules: Object.fromEntries(
      [...svg.matchAll(/class="module box-(\w+)" data-module="([^"]+)"/g)].map((m) => [
        m[2]!,
        m[1]!,
      ]),
    ),
    edges: Object.fromEntries(
      [...svg.matchAll(/class="edge line-(\w+)" data-from="([^"]+)" data-to="([^"]+)"/g)].map(
        (m) => [`${m[2]}→${m[3]}`, m[1]!],
      ),
    ),
  };
};

const mermaidMarks = (): Marks => {
  const text = moduleMermaid(graph, styles);
  const byColor = Object.fromEntries(
    Object.entries(DIFF_COLORS).map(([mark, color]) => [color, mark]),
  );
  const links = [...text.matchAll(/^ {2}m_(\w+) -\.?->(?:\|"[^"]*"\|)? m_(\w+)$/gm)].map(
    (m) => `${m[1]}→${m[2]}`,
  );
  const edges: Record<string, string> = {};
  for (const m of text.matchAll(/^ {2}linkStyle (\d+) stroke:(#[0-9a-f]{6})/gm))
    edges[links[Number(m[1])]!] = byColor[m[2]!]!;
  return {
    modules: Object.fromEntries(
      [...text.matchAll(/^ {2}class m_(\w+) (\w+)$/gm)].map((m) => [m[1]!, m[2]!]),
    ),
    edges: Object.fromEntries(
      Object.entries(edges).filter(([key]) =>
        layout.routes.some((route) => `${route.from}→${route.to}` === key),
      ),
    ),
  };
};

describe("one change set in every renderer", () => {
  it("marks the same modules and dependencies in the terminal, the page and Mermaid", () => {
    const model = modelMarks();

    expect(model.modules).toMatchObject({
      bots: "added",
      discord: "removed",
      storage: "moved",
      ws: "changed",
      poker: "kept",
    });
    expect(model.edges["bots→lobby"]).toBe("added");
    expect(terminalMarks()).toEqual(model);
    expect(pageMarks()).toEqual(model);
    expect(mermaidMarks()).toEqual(model);
  });

  it("lists the same changes in words", () => {
    expect(views.lines).toEqual([
      "module bots added",
      "module discord removed",
      "module storage moved from infra to domain",
      "module ws changed: path",
      "dependency bots → lobby added",
    ]);
  });
});
