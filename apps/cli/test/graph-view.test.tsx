import { afterEach, describe, expect, it } from "vitest";
import type { GraphState } from "@/features/graph/model/graph-state.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { GraphView } from "@/views/graph/graph-view.tsx";
import { renderAt, trimFrame } from "./render-at.tsx";
import { until } from "./until.ts";
import { pokerView } from "./view-fixture.ts";

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

const mount = (columns: number, rows = 30, notice?: string) => {
  const opened: { target: EditorTarget; state: GraphState }[] = [];
  let quit = false;
  const view = renderAt(
    <GraphView
      {...pokerView()}
      {...(notice ? { notice } : {})}
      onOpen={(target, state) => opened.push({ target, state })}
      onQuit={() => {
        quit = true;
      }}
    />,
    columns,
    rows,
  );
  mounted.push(view.unmount);
  return { view, opened, hasQuit: () => quit };
};

describe("GraphView", () => {
  it("draws the graph and the selected module's evidence at 120 columns", async () => {
    const { view } = mount(120);
    const frame = await until(view.lastFrame, "q quit");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · discord-poker · 6 modules · 3 errors · 1 warning
                     └───────┘ ╎ ╎  └─────────┘
                           ▲   ╎ ╎
                           ╎┌╌╌┘ ╎
                           └┼╌╌╌╌┼╌╌╌┐
                            ╎    ╎   ╎
                     ┌──────┴┐   ╎  ┌┴────────┐
      application    │ lobby │   ╎  │ session │
                     └──────┬┘   ╎  └┬────────┘
                            │    ╎   │
                            │    ╎   │
                            │    ╎   │
                            └─┐  ╎  ┌┘
                              ▼  ╎  ▼
                             ┌───┴───┐
      domain                 │ poker │
                             └───────┘

      ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      poker · domain · src/domain/poker · 1 file
      uses
        → storage  breaks domain-pure, layers, via-contracts  src/domain/poker/engine.ts:3
      used by
        ← lobby  via GameEngine  src/app/lobby/lobby.ts:1
        ← session  via GameEngine  src/app/session/session.ts:1
      contracts
        provides GameEngine
      violations
        ✗ domain-pure: poker depends on storage, which domain-pure forbids
      ←↑↓→/hjkl move · enter evidence · / search · ? help · q quit"
    `);
  });

  it("fits 80 columns", async () => {
    const { view } = mount(80, 34);
    const frame = await until(view.lastFrame, "q quit");

    expect(frame.split("\n").every((line) => line.length <= 80)).toBe(true);
    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · discord-poker · 6 modules · 3 errors · 1 warning
                     ┌───────┐ ╎ ╎  ┌─────────┐
      transport      │  ws   │ ╎ ╎  │ discord │
                     └───────┘ ╎ ╎  └─────────┘
                           ▲   ╎ ╎
                           ╎┌╌╌┘ ╎
                           └┼╌╌╌╌┼╌╌╌┐
                            ╎    ╎   ╎
                     ┌──────┴┐   ╎  ┌┴────────┐
      application    │ lobby │   ╎  │ session │
                     └──────┬┘   ╎  └┬────────┘
                            │    ╎   │
                            │    ╎   │
                            │    ╎   │
                            └─┐  ╎  ┌┘
                              ▼  ╎  ▼
                             ┌───┴───┐
      domain                 │ poker │
                             └───────┘

      ────────────────────────────────────────────────────────────────────────────────
      poker · domain · src/domain/poker · 1 file
      uses
        → storage  breaks domain-pure, layers, via-contracts  src/domain/poker/engine…
      used by
        ← lobby  via GameEngine  src/app/lobby/lobby.ts:1
        ← session  via GameEngine  src/app/session/session.ts:1
      contracts
        provides GameEngine
      violations
        ✗ domain-pure: poker depends on storage, which domain-pure forbids
          why: domain must not depend on transport, infra
          src/domain/poker/engine.ts:3  import x from "../src/infra/storage/table-rep…
      ←↑↓→/hjkl move · enter evidence · / search · ? help · q quit"
    `);
  });

  it("lists modules with their neighbours below 80 columns", async () => {
    const { view } = mount(60, 24);
    const frame = await until(view.lastFrame, "q quit");

    expect(frame).toContain("› poker  → storage");
    expect(frame).not.toContain("┌");

    view.stdin.write("k");
    await until(view.lastFrame, "session · application");
    expect(view.lastFrame()).toContain("› session  → poker, ws");
  });

  it("moves between modules and follows with the panel", async () => {
    const { view } = mount(120);
    await until(view.lastFrame, "poker · domain");

    view.stdin.write("\u001B[A");
    await until(view.lastFrame, "lobby · application");
    view.stdin.write("l");
    await until(view.lastFrame, "session · application");
    view.stdin.write("h");
    const frame = await until(view.lastFrame, "lobby · application");

    expect(frame).toContain("  → poker  via GameEngine  src/app/lobby/lobby.ts:1");
  });

  it("opens the cited line from the evidence list and quits with q", async () => {
    const { view, opened, hasQuit } = mount(120);
    await until(view.lastFrame, "q quit");

    view.stdin.write("\r");
    await until(view.lastFrame, "enter open in $EDITOR");
    view.stdin.write("j");
    view.stdin.write("\r");
    await until(() => (opened.length > 0 ? "opened" : ""), "opened");
    expect(opened[0]?.target).toEqual({ file: "src/domain/poker/engine.ts", line: 3 });
    expect(opened[0]?.state.mode).toBe("evidence");

    view.stdin.write("\u001B");
    await until(view.lastFrame, "/ search");
    view.stdin.write("q");
    await until(() => (hasQuit() ? "quit" : ""), "quit");
  });

  it("searches a module by name and shows help", async () => {
    const { view } = mount(
      120,
      30,
      "Facts are stale for 1 file; run arch scan for the current code.",
    );
    await until(view.lastFrame, "Facts are stale");

    view.stdin.write("/");
    await until(view.lastFrame, "enter jump");
    view.stdin.write("STOR");
    await until(view.lastFrame, "/STOR");
    view.stdin.write("\r");
    const found = await until(view.lastFrame, "storage · infra");
    view.stdin.write("?");
    await until(view.lastFrame, "lines: blue contract");
    view.stdin.write("\u001B");
    await until(view.lastFrame, "/ search");

    expect(found).toContain("  ← poker  breaks domain-pure");
  });
});
