import { describe, expect, it } from "vitest";
import {
  diffGraphs,
  diffStyles,
  escapeXml,
  graphSvg,
  layoutGraph,
  layoutSequence,
  sequenceSvg,
  unionGraph,
} from "../src/index.ts";
import { Spec } from "@arch/schema";
import { factsOf, graphOf, pokerEdges, pokerSpec, violationEdge } from "./fixtures.ts";

describe("graphSvg", () => {
  it("draws a box per module and a styled line per edge from the grid layout", () => {
    const graph = graphOf(pokerSpec, factsOf([...pokerEdges, violationEdge]));
    const layout = layoutGraph(graph);
    const svg = graphSvg(graph, layout);

    expect(svg.match(/<g class="module box-box"/g)).toHaveLength(6);
    expect(svg.match(/<polyline class="edge /g)).toHaveLength(layout.routes.length);
    expect(svg).toContain('class="edge line-violation" data-from="poker" data-to="storage"');
    expect(svg).toMatch(
      /line-violation" data-from="poker"[^>]*stroke-dasharray="5 4"[^>]*marker-end="url\(#graph-arrow-violation\)"/,
    );
    expect(svg).toContain("<title>poker → storage: violation — breaks domain-pure:poker→storage");
    expect(svg).toContain(`width="${layout.width * 9}" height="${layout.height * 18}"`);
  });

  it("styles a diff drawn together", () => {
    const before = graphOf(pokerSpec);
    const after = graphOf(
      Spec.parse({
        ...pokerSpec,
        modules: {
          ...pokerSpec.modules,
          bots: { layer: "application", path: "src/bots", deps: ["poker"] },
        },
      }),
    );
    const union = unionGraph(before, after);
    const svg = graphSvg(union, layoutGraph(union), diffStyles(diffGraphs(before, after)), "diff");

    expect(svg).toContain('<g class="module box-added" data-module="bots">');
    expect(svg).toContain('class="edge line-added" data-from="bots" data-to="poker"');
    expect(svg).toContain('<marker id="diff-arrow-added"');
    expect(svg).toContain('marker-end="url(#diff-arrow-added)"');
    expect(svg).not.toContain('id="graph-arrow-');
  });

  it("escapes names", () => {
    expect(escapeXml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("sequenceSvg", () => {
  it("writes each row as text with a class per evidence kind", () => {
    const sequence = layoutSequence(graphOf(pokerSpec).flowSteps.playerAction!);
    const svg = sequenceSvg(sequence, "flow playerAction");

    expect(svg.match(/<text /g)).toHaveLength(sequence.rows.length);
    expect(svg).toContain('<tspan class="seq-missing">');
    expect(svg).toContain('<tspan class="seq-participant">client</tspan>');
    expect(svg).toContain('aria-label="flow playerAction"');
  });
});
