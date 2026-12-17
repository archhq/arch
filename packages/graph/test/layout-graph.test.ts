import { describe, expect, it } from "vitest";
import {
  type ArchGraph,
  type GraphLayout,
  countCrossings,
  gridToText,
  layoutGraph,
  orderInLayer,
  paintLayout,
} from "../src/index.ts";
import { factsOf, graphOf, pokerEdges, pokerSpec, specOf, violationEdge } from "./fixtures.ts";

const draw = (graph: ArchGraph) => gridToText(paintLayout(layoutGraph(graph), graph));

const layered = (layers: string[], modules: Record<string, { layer: string; deps?: string[] }>) =>
  graphOf(
    specOf({
      layers: { order: layers },
      modules: Object.fromEntries(
        Object.entries(modules).map(([name, module]) => [name, { ...module, path: `src/${name}` }]),
      ),
    }),
  );

const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
};

const randomGraph = (seed: number): ArchGraph => {
  const random = createRandom(seed);
  const layers = Array.from(
    { length: 1 + Math.floor(random() * 4) },
    (_, index) => `layer${index}`,
  );
  const names: string[] = [];
  const modules: Record<string, { layer: string; deps: string[] }> = {};
  for (const layer of layers) {
    for (let index = 0; index < 1 + Math.floor(random() * 4); index++) {
      const name = `${layer}m${index}${"x".repeat(Math.floor(random() * 8))}`;
      names.push(name);
      modules[name] = { layer, deps: [] };
    }
  }
  for (const name of names) {
    modules[name]!.deps = names.filter((other) => other !== name && random() < 0.3);
  }
  return layered(layers, modules);
};

const insideBox = (layout: GraphLayout, x: number, y: number) =>
  layout.boxes.some((box) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h);

const touches = (box: GraphLayout["boxes"][number], point: { x: number; y: number }) =>
  (point.x >= box.x &&
    point.x < box.x + box.w &&
    (point.y === box.y - 1 || point.y === box.y + box.h)) ||
  (point.y >= box.y &&
    point.y < box.y + box.h &&
    (point.x === box.x - 1 || point.x === box.x + box.w));

describe("layoutGraph", () => {
  it("draws discord-poker with layers as bands, outermost on top", () => {
    expect(`\n${draw(graphOf(pokerSpec))}`).toMatchInlineSnapshot(`
      "
      ──────────────────────────────────────── infra

                 ┌─────────┐
                 │ storage │
                 └─────────┘
                    ▲
                    │
                    │
                    │
      ──────────────│───────────────────── transport
                    │
          ┌───────┐ │    ┌─────────┐
          │  ws   │ │    │ discord │
          └───────┘ │    └─────────┘
                 ▲  │
                 └──┼─────┐
                 ┌──┘     │
                 │        │
      ───────────│────────│───────────── application
                 │        │
          ┌──────┴┐      ┌┴────────┐
          │ lobby │      │ session │
          └──────┬┘      └┬────────┘
                 │        │
                 │        │
                 │        │
                 └─┐     ┌┘
      ─────────────│─────│─────────────────── domain
                   ▼     ▼
                  ┌───────┐
                  │ poker │
                  └───────┘
      "
    `);
  });

  it("dashes violations and edges without facts", () => {
    expect(`\n${draw(graphOf(pokerSpec, factsOf([...pokerEdges, violationEdge])))}`)
      .toMatchInlineSnapshot(`
        "
        ──────────────────────────────────────── infra

                   ┌─────────┐
                   │ storage │
                   └─────────┘
                      ▲ ▲
                      ╎ ╎
                      ╎ ╎
                      ╎ ╎
        ──────────────╎─╎─────────────────── transport
                      ╎ ╎
            ┌───────┐ ╎ ╎  ┌─────────┐
            │  ws   │ ╎ ╎  │ discord │
            └─────┬─┘ ╎ ╎  └─────────┘
                  ╎▲  ╎ ╎
                  ╎└╌╌┼╌┼╌╌╌┐
                  ╎┌╌╌┘ ╎   ╎
                  └┼╌╌╌╌┼╌╌╌┼┐
        ───────────╎────╎───╎╎──────────── application
                   ╎    ╎   ╎▼
            ┌──────┴┐   ╎  ┌┴────────┐
            │ lobby │   ╎  │ session │
            └──────┬┘   ╎  └┬────────┘
                   │    ╎   │
                   │    ╎   │
                   │    ╎   │
                   └─┐  ╎  ┌┘
        ─────────────│──╎──│─────────────────── domain
                     ▼  ╎  ▼
                    ┌───┴───┐
                    │ poker │
                    └───────┘
        "
      `);
  });

  it("draws a chain, a fan-in and a cycle", () => {
    const chain = layered(["core", "app", "ui"], {
      ui: { layer: "ui", deps: ["app"] },
      app: { layer: "app", deps: ["core"] },
      core: { layer: "core" },
    });
    const fanIn = layered(["core", "app"], {
      a: { layer: "app", deps: ["core"] },
      b: { layer: "app", deps: ["core"] },
      c: { layer: "app", deps: ["core"] },
      core: { layer: "core" },
    });
    const cycle = layered(["core"], {
      left: { layer: "core", deps: ["right"] },
      right: { layer: "core", deps: ["left"] },
    });

    expect(`\n${draw(chain)}`).toMatchInlineSnapshot(`
      "
      ─────────────────── ui

          ┌───────┐
          │  ui   │
          └───┬───┘
              │
              │
              │
              │
      ────────│───────── app
              ▼
          ┌───────┐
          │  app  │
          └───┬───┘
              │
              │
              │
              │
      ────────│──────── core
              ▼
          ┌───────┐
          │ core  │
          └───────┘
      "
    `);
    expect(`\n${draw(fanIn)}`).toMatchInlineSnapshot(`
      "
      ──────────────────────────────────────────────── app

          ┌───────┐      ┌───────┐      ┌───────┐
          │   a   │      │   b   │      │   c   │
          └──────┬┘      └───┬───┘      └┬──────┘
                 │           │           │
                 │           │           │
                 │           │           │
                 └────────┐  │  ┌────────┘
      ────────────────────│──│──│──────────────────── core
                          ▼  ▼  ▼
                         ┌───────┐
                         │ core  │
                         └───────┘
      "
    `);
    expect(`\n${draw(cycle)}`).toMatchInlineSnapshot(`
      "
      ──────────────────────────────── core

          ┌───────┐      ┌───────┐
          │ left  ├─────▶│ right │
          └───────┘      └┬──────┘
                 ▲────────┘"
    `);
  });

  it("draws an empty spec as an empty grid", () => {
    const layout = layoutGraph(layered(["core"], {}));

    expect(layout.boxes).toEqual([]);
    expect(layout.routes).toEqual([]);
  });

  it("routes every edge from its source to its target without entering a module frame", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const graph = randomGraph(seed);
      const layout = layoutGraph(graph);
      const boxes = new Map(layout.boxes.map((box) => [box.name, box]));

      expect(layout.routes).toHaveLength(graph.edges.length);
      for (const route of layout.routes) {
        expect(touches(boxes.get(route.from)!, route.points[0]!)).toBe(true);
        expect(touches(boxes.get(route.to)!, route.points.at(-1)!)).toBe(true);
        const inside = route.points.filter((point) => insideBox(layout, point.x, point.y));
        const jumps = route.points.slice(1).filter((point, index) => {
          const previous = route.points[index]!;
          return Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y) !== 1;
        });
        expect(inside, `seed ${seed} ${route.from}→${route.to}`).toEqual([]);
        expect(jumps).toEqual([]);
      }
      expect(gridToText(paintLayout(layout, graph))).toBe(
        gridToText(paintLayout(layoutGraph(graph), graph)),
      );
    }
  });
});

describe("orderInLayer", () => {
  it("reorders a band by barycenter to remove crossings", () => {
    const bands = [
      ["a", "b"],
      ["y", "x"],
    ];
    const links = [
      { from: "a", to: "x" },
      { from: "b", to: "y" },
    ];

    expect(countCrossings(bands, links)).toBe(1);
    const ordered = orderInLayer(bands, links);
    expect(ordered).toEqual([
      ["a", "b"],
      ["x", "y"],
    ]);
    expect(countCrossings(ordered, links)).toBe(0);
  });

  it("keeps the order when nothing crosses, and ignores links outside adjacent bands", () => {
    const bands = [["a"], ["b"], ["c", "d"]];

    expect(
      orderInLayer(bands, [
        { from: "a", to: "d" },
        { from: "ghost", to: "a" },
      ]),
    ).toEqual(bands);
  });
});
