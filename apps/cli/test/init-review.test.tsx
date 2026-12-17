import { buildGraph, layoutGraph, paintLayout } from "@arch/graph";
import { Spec } from "@arch/schema";
import { checkRules } from "@arch/rules";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it, vi } from "vitest";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { InitGraphView } from "@/views/init/init-graph-view.tsx";
import { renderAt } from "./render-at.tsx";
import { until } from "./until.ts";
import { reviewRows } from "@/features/init/lib/review-rows.ts";

const spec = Spec.parse(discordPokerSpec);
const edge = (from: string, to: string) => ({
  from,
  line: 1,
  kind: "import" as const,
  to,
  symbols: [],
  text: "x",
});
const facts = {
  version: 1 as const,
  files: Object.fromEntries(
    ["src/domain/poker/a.ts", "src/infra/storage/b.ts", "src/app/lobby/c.ts"].map((file) => [
      file,
      { hash: `sha256:${"0".repeat(64)}` },
    ]),
  ),
  edges: [
    edge("src/domain/poker/a.ts", "src/infra/storage/b.ts"),
    edge("src/app/lobby/c.ts", "src/domain/poker/a.ts"),
  ],
};
const rows = reviewRows(spec, checkRules({ spec, facts, unmapped: "warn" }));

describe("reviewRows", () => {
  it("shows the layers, each module with its actual dependencies, and the violations", () => {
    const texts = rows.map((row) => row.text);

    expect(texts[0]).toBe("discord-poker: 4 layers, 6 modules, 3 contracts, 4 rules");
    expect(texts[1]).toMatch(/^✗ 3 violations on the current code/);
    expect(texts).toContain("  poker depends on storage, which domain-pure forbids");
    expect(texts).toContain("  poker  src/domain/poker  1 file");
    expect(texts).toContain("    → storage");
    expect(texts).toContain("  discord  src/transport/discord  0 files");
    expect(texts).toContain("    → (no dependencies)");
    expect(texts.at(-2)).toBe("contracts: GameEngine, TableRepo, Realtime");
    expect(texts.at(-1)).toBe("rules: domain-pure, no-cycles, via-contracts, authoritative-server");
  });

  it("says none for a spec without contracts or rules", () => {
    const bare = Spec.parse({ name: "bare", layers: { order: ["core"] }, modules: {} });

    expect(
      reviewRows(
        bare,
        checkRules({ spec: bare, facts: { version: 1, files: {}, edges: [] }, unmapped: "warn" }),
      ).map((row) => row.text),
    ).toEqual([
      "bare: 1 layer, 0 modules, 0 contracts, 0 rules",
      "✓ passes on the current code (0 warnings)",
      "core",
      "contracts: none",
      "rules: none",
    ]);
  });
});

describe("InitGraphView", () => {
  const mount = () => {
    const decisions: ReviewDecision[] = [];
    const graph = buildGraph({ spec, result: checkRules({ spec, facts, unmapped: "warn" }) });
    const layout = layoutGraph(graph);
    const view = renderAt(
      <InitGraphView
        graph={graph}
        layout={layout}
        cells={paintLayout(layout, graph)}
        onDecide={(decision) => decisions.push(decision)}
      />,
      110,
      30,
    );
    return { view, decisions };
  };

  it("draws the drafted architecture as a graph with the keys to write, refine or discard", async () => {
    const { view } = mount();

    const frame = await until(view.lastFrame, "q discard");

    expect(frame).toContain("arch init · the drafted architecture · discord-poker");
    expect(frame).toContain("│ poker │");
    expect(frame).toContain(
      "a write arch/spec.js · r refine · [ ] layers · ? all keys · q discard",
    );
    view.unmount();
  });

  it("refines with the typed prompt on r", async () => {
    const { view, decisions } = mount();
    await until(view.lastFrame, "q discard");

    view.stdin.write("r");
    await until(view.lastFrame, "what to change: ");
    view.stdin.write("merge x");
    await until(view.lastFrame, "merge x▏");
    view.stdin.write("\r");

    await vi.waitFor(() => expect(decisions).toEqual([{ kind: "refine", feedback: "merge x" }]));
    view.unmount();
  });

  it("writes on a and discards on q", async () => {
    const written = mount();
    await until(written.view.lastFrame, "q discard");
    written.view.stdin.write("a");
    await vi.waitFor(() => expect(written.decisions).toEqual([{ kind: "write" }]));
    written.view.unmount();

    const discarded = mount();
    await until(discarded.view.lastFrame, "q discard");
    discarded.view.stdin.write("q");
    await vi.waitFor(() => expect(discarded.decisions).toEqual([{ kind: "discard" }]));
    discarded.view.unmount();
  });
});
