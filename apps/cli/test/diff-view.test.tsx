import { buildGraph, diffViews } from "@arch/graph";
import { Spec } from "@arch/schema";
import { afterEach, describe, expect, it } from "vitest";
import { diffAction } from "@/features/diff/lib/diff-keymap.ts";
import { initialDiffState, reduceDiff } from "@/features/diff/model/diff-state.ts";
import { withOptionalValues } from "@/shared/lib/optional-values.ts";
import { DiffView } from "@/views/diff/diff-view.tsx";
import { renderAt, trimFrame } from "./render-at.tsx";
import { until } from "./until.ts";
import { pokerViewSpec } from "./view-fixture.ts";

const after = Spec.parse({
  ...pokerViewSpec,
  modules: {
    ...pokerViewSpec.modules,
    storage: { ...pokerViewSpec.modules.storage!, layer: "domain" },
    bots: { layer: "application", path: "src/app/bots", deps: ["lobby"] },
  },
});
const views = diffViews(buildGraph({ spec: pokerViewSpec }), buildGraph({ spec: after }));

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

describe("DiffView", () => {
  it("lists the changes above the graph and cycles together, before and after with d", async () => {
    let quit = 0;
    const view = renderAt(
      <DiffView views={views} title="arch view · arch/spec.js since HEAD" onQuit={() => quit++} />,
      100,
      30,
    );
    mounted.push(view.unmount);
    const frame = await until(view.lastFrame, "q/esc quit");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · arch/spec.js since HEAD · together
      module bots added
      module storage moved from infra to domain
      dependency bots → lobby added
      ────────────────────────────────────────────────────────────────────────────────────────────────────
      ────────────────────────────────────────────────────────────────────────────────────────── transport

                 ┌───────┐      ┌─────────┐
                 │  ws   │      │ discord │
                 └───────┘      └─────────┘
                        ▲
                        └─┐
                          │
                          │
      ────────────────────│─────────────────────────────────────────────────────────────────── application
                          │
          ┌───────┐      ┌┴────────┐      ┌───────┐
          │ lobby │◀┐    │ session │      │ bots  │
          └─────┬┬┘ │    └────────┬┘      └┬──────┘
                ││  │             │        │
                ││  └─────────────┼────────┘
                └┼────────────────┼─┐
                 └┐               └┐│
      ────────────│────────────────││────────────────────────────────────────────────────────────── domain
                  ▼                ▼▼
                 ┌─────────┐      ┌───────┐
                 │ storage │      │ poker │
                 └─────────┘      └───────┘

      d together/before/after · ←↑↓→/hjkl pan · q/esc quit"
    `);
    view.stdin.write("d");
    await until(view.lastFrame, "since HEAD · before");
    view.stdin.write("d");
    await until(view.lastFrame, "since HEAD · after");
    view.stdin.write("q");
    await until(() => (quit > 0 ? "done" : ""), "done");
    expect(quit).toBe(1);
  });

  it("says when nothing changed and offers to go back", async () => {
    const same = diffViews(
      buildGraph({ spec: pokerViewSpec }),
      buildGraph({ spec: pokerViewSpec }),
    );
    const view = renderAt(
      <DiffView views={same} title="arch edit" canQuitBack onQuit={() => {}} />,
      80,
      12,
    );
    mounted.push(view.unmount);
    const frame = await until(view.lastFrame, "q/esc back");

    expect(frame).toContain("No changes to modules, dependencies or flows.");
  });
});

describe("diff keys and state", () => {
  it("pans within the graph and resets the view when the mode changes", () => {
    const bounds = { maxX: 10, maxY: 4 };
    const panned = [
      diffAction("l", {}),
      diffAction("", { downArrow: true }),
      diffAction("", { rightArrow: true }),
    ].reduce((state, action) => reduceDiff(state, action, bounds), initialDiffState);

    expect(panned).toEqual({ mode: "together", x: 10, y: 3 });
    expect(reduceDiff(panned, diffAction("h", {}), bounds)).toMatchObject({ x: 2 });
    expect(reduceDiff(panned, diffAction("", { upArrow: true }), bounds)).toMatchObject({ y: 0 });
    expect(reduceDiff(panned, diffAction("", { leftArrow: true }), bounds)).toMatchObject({ x: 2 });
    expect(reduceDiff(panned, diffAction("d", {}), bounds)).toEqual({ mode: "before", x: 0, y: 0 });
    expect(diffAction("", { escape: true })).toEqual({ type: "quit" });
    expect(diffAction("z", {})).toEqual({ type: "none" });
    expect(reduceDiff(panned, { type: "none" }, bounds)).toBe(panned);
  });
});

describe("withOptionalValues", () => {
  it("gives --diff an empty value when the next word is a flag or missing", () => {
    expect(withOptionalValues(["view", "--diff", "--html"])).toEqual(["view", "--diff=", "--html"]);
    expect(withOptionalValues(["view", "--diff"])).toEqual(["view", "--diff="]);
    expect(withOptionalValues(["view", "--diff", "HEAD~2", "--html"])).toEqual([
      "view",
      "--diff",
      "HEAD~2",
      "--html",
    ]);
  });
});
