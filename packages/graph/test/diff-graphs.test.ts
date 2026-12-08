import { describe, expect, it } from "vitest";
import { changeLines, diffGraphs, diffStyles, diffViews, unionGraph } from "../src/index.ts";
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
        moved: [],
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
      "changed",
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

describe("moved modules, change lines and diff views", () => {
  const moved = Spec.parse({
    ...pokerSpec,
    modules: { ...pokerSpec.modules, storage: { ...pokerSpec.modules.storage!, layer: "domain" } },
  });

  it("reports a layer change as a move, not a field change", () => {
    const diff = diffGraphs(graphOf(pokerSpec), graphOf(moved));

    expect(diff.nodes.moved).toEqual([{ name: "storage", from: "infra", to: "domain" }]);
    expect(diff.nodes.changed).toEqual([]);
    expect(diff.isEmpty).toBe(false);
    expect(changeLines(diff)).toEqual(["module storage moved from infra to domain"]);
  });

  it("lists every kind of change in words", () => {
    expect(changeLines(diffGraphs(graphOf(pokerSpec), graphOf(changed)))).toEqual([
      "module bots added",
      "module discord removed",
      "module lobby changed: consumes",
      "module ws changed: path, deps",
      "dependency bots → poker added",
      "dependency ws → lobby added",
      "dependency lobby → storage removed",
      "flow join added",
      "flow playerAction changed",
    ]);
  });

  it("lays out the change three ways with the same marks", () => {
    const views = diffViews(graphOf(pokerSpec), graphOf(moved));

    expect(views.lines).toEqual(["module storage moved from infra to domain"]);
    expect(views.together.layout.boxes.map((box) => box.name)).toContain("storage");
    expect(views.before.graph.nodes.find((node) => node.name === "storage")?.layer).toBe("infra");
    expect(
      views.after.styles.box!(views.after.graph.nodes.find((node) => node.name === "storage")!),
    ).toBe("moved");
  });
});
