import { describe, expect, it } from "vitest";
import { diffGraphs, diffStyles, unionGraph } from "../src/index.ts";
import { graphOf, pokerSpec } from "./fixtures.ts";
import { Spec } from "@arch/schema";

const changed = Spec.parse({
  ...pokerSpec,
  modules: {
    ...Object.fromEntries(Object.entries(pokerSpec.modules).filter(([name]) => name !== "discord")),
    lobby: { ...pokerSpec.modules.lobby!, consumes: ["GameEngine"] },
    ws: { ...pokerSpec.modules.ws!, path: "src/net/ws", deps: ["lobby"] },
    bots: { layer: "application", path: "src/app/bots", consumes: ["GameEngine"] },
  },
  flows: {
    ...pokerSpec.flows,
    playerAction: pokerSpec.flows.playerAction!.slice(0, 2),
    join: ["lobby → poker: join"],
  },
});

describe("diffGraphs", () => {
  it("is empty for the same spec", () => {
    expect(diffGraphs(graphOf(pokerSpec), graphOf(pokerSpec)).isEmpty).toBe(true);
  });

  it("lists added, removed and changed modules, edges and flows", () => {
    const diff = diffGraphs(graphOf(pokerSpec), graphOf(changed));

    expect(diff).toEqual({
      nodes: {
        added: ["bots"],
        removed: ["discord"],
        changed: [
          { name: "lobby", fields: ["consumes"] },
          { name: "ws", fields: ["path", "deps"] },
        ],
      },
      edges: {
        added: [
          { from: "bots", to: "poker" },
          { from: "ws", to: "lobby" },
        ],
        removed: [{ from: "lobby", to: "storage" }],
        changed: [],
      },
      flows: { added: ["join"], removed: [], changed: ["playerAction"] },
      isEmpty: false,
    });
  });

  it("marks an edge whose contracts changed", () => {
    const before = Spec.parse({
      ...pokerSpec,
      modules: { ...pokerSpec.modules, lobby: { ...pokerSpec.modules.lobby!, deps: ["poker"] } },
    });

    expect(diffGraphs(graphOf(pokerSpec), graphOf(before)).edges.changed).toEqual([
      { from: "lobby", to: "poker" },
    ]);
  });
});

describe("unionGraph and diffStyles", () => {
  it("keeps removed modules and edges so both versions can be drawn together", () => {
    const before = graphOf(pokerSpec);
    const after = graphOf(changed);
    const union = unionGraph(before, after);
    const styles = diffStyles(diffGraphs(before, after));
    const style = (name: string) => styles.box!(union.nodes.find((node) => node.name === name)!);
    const line = (from: string, to: string) =>
      styles.line!(union.edges.find((edge) => edge.from === from && edge.to === to)!);

    expect(union.nodes.map((node) => node.name)).toContain("discord");
    expect([style("bots"), style("ws"), style("discord"), style("poker")]).toEqual([
      "added",
      "added",
      "removed",
      "kept",
    ]);
    expect([line("bots", "poker"), line("lobby", "storage"), line("session", "poker")]).toEqual([
      "added",
      "removed",
      "kept",
    ]);
  });
});
