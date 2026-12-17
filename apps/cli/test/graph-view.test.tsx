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
                 ▲  ╎ ╎
                 └╌╌┼╌┼╌╌╌┐
                 ┌╌╌┘ ╎   ╎
                 ╎    ╎   ╎
      ───────────╎────╎───╎─────────────────────────────────────────────────────────────────────────────────────── application
                 ╎    ╎   ╎
          ┌──────┴┐   ╎  ┌┴────────┐
          │ lobby │   ╎  │ session │
          └──────┬┘   ╎  └┬────────┘
                 │    ╎   │
                 │    ╎   │
                 │    ╎   │
                 └─┐  ╎  ┌┘
      ─────────────│──╎──│───────────────────────────────────────────────────────────────────────────────────────────── domain
                   ▼  ╎  ▼
                  ┌───┴───┐
                  │ poker │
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
      ←↑↓→ move · enter zoom · [ ] layer · ? help · q quit"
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
          │  ws   │ ╎ ╎  │ discord │
          └───────┘ ╎ ╎  └─────────┘
                 ▲  ╎ ╎
                 └╌╌┼╌┼╌╌╌┐
                 ┌╌╌┘ ╎   ╎
                 ╎    ╎   ╎
      ───────────╎────╎───╎─────────────────────────────────────────────── application
                 ╎    ╎   ╎
          ┌──────┴┐   ╎  ┌┴────────┐
          │ lobby │   ╎  │ session │
          └──────┬┘   ╎  └┬────────┘
                 │    ╎   │
                 │    ╎   │
                 │    ╎   │
                 └─┐  ╎  ┌┘
      ─────────────│──╎──│───────────────────────────────────────────────────── domain
                   ▼  ╎  ▼
                  ┌───┴───┐
                  │ poker │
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
      ←↑↓→ move · enter zoom · [ ] layer · ? help · q quit"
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
    view.stdin.write("\r");
    view.stdin.write("\r");
    await until(view.lastFrame, "enter open in $EDITOR");
    view.stdin.write("j");
    view.stdin.write("\r");
    await until(() => (opened.length > 0 ? "opened" : ""), "opened");
    expect(opened[0]?.target).toEqual({ file: "src/domain/poker/engine.ts", line: 3 });
    expect(opened[0]?.state.mode).toBe("evidence");

    view.stdin.write("\u001B");
    await until(view.lastFrame, "? help");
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
    await until(view.lastFrame, "? help");

    expect(found).toContain("  ← poker  breaks domain-pure");
  });
});

describe("GraphView zoom", () => {
  it("draws the graph of a layer with its modules in detail and the neighbours around", async () => {
    const { view } = mount(110, 50);
    await until(view.lastFrame, "q quit");

    view.stdin.write("[");
    const frame = await until(view.lastFrame, "› application");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · discord-poker › application · 5 modules · 3 errors · 1 warning
      ──────────────────────────────────────────────────────────────────────────────────────────────────────── infra

                                         ┌─────────┐
                                         │ storage │
                                         └─────────┘
                                          ▲
                                        ┌╌┘
                                        ╎
                                        ╎
      ──────────────────────────────────╎───────────────────────────────────────────────────────────────── transport
                                        ╎
                                        ╎ ┌───────┐
                                        ╎ │  ws   │
                                        ╎ └───────┘
                                        ╎        ▲
                                        ╎        └╌┐
                                        ╎          ╎
                                        ╎          ╎
      ──────────────────────────────────╎──────────╎──────────────────────────────────────────────────── application
                                        ╎          ╎
          ┌─────────────────────────────┴──┐      ┌┴──────────────────────────────┐
          │             lobby              │      │            session            │
          │ src/app/lobby                  │      │ src/app/session               │
          │ 1 file · uses 2 · used by 0    │      │ 1 file · uses 2 · used by 0   │
          │ consumes GameEngine, TableRepo │      │ consumes GameEngine, Realtime │
          └───────────────────────────────┬┘      └┬──────────────────────────────┘
                                          │        │
                                          │        │
                                          │        │
                                          └┐     ┌─┘
      ─────────────────────────────────────│─────│─────────────────────────────────────────────────────────── domain
                                           ▼     ▼
                                          ┌───────┐
                                          │ poker │
                                          └───────┘







      ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
      application · 2 modules · 2 files
      depends on
        → infra  1 edge  lobby → storage
        → transport  1 edge  session → ws
        → domain  2 edges  lobby → poker, session → poker
      ←↑↓→ move · enter zoom · esc back · [ ] layer · ? help · q quit"
    `);
  });

  it("zooms to a module on enter, shows its evidence on the next enter and steps back with esc", async () => {
    const { view } = mount(110, 50);
    await until(view.lastFrame, "q quit");

    view.stdin.write("\r");
    await until(view.lastFrame, "› domain");
    view.stdin.write("\r");
    const module = await until(view.lastFrame, "› poker");
    view.stdin.write("\r");
    await until(view.lastFrame, "enter open in $EDITOR");
    view.stdin.write("\u001b");
    await until(view.lastFrame, "esc back");
    view.stdin.write("\u001b");
    view.stdin.write("\u001b");
    await until(view.lastFrame, "enter zoom");

    expect(`\n${trimFrame(module)}`).toMatchInlineSnapshot(`
      "
      arch view · discord-poker › domain › poker · 4 modules · 3 errors · 1 warning
      ──────────────────────────────────────────────────────────────────────────────────────────────────────── infra

                        ┌─────────┐
                        │ storage │
                        └─────────┘
                             ▲
                             ╎
                             ╎
                             ╎
      ───────────────────────╎────────────────────────────────────────────────────────────────────────── application
                             ╎
                 ┌───────┐   ╎  ┌─────────┐
                 │ lobby │   ╎  │ session │
                 └───┬───┘   ╎  └────┬────┘
                     │       ╎       │
                     │       ╎       │
                     │       ╎       │
                     │       ╎       │
      ───────────────│───────╎───────│─────────────────────────────────────────────────────────────────────── domain
                     ▼       ╎       ▼
          ┌──────────────────┴───────────────────┐
          │                poker                 │
          │ src/domain/poker                     │
          │ 1 file · uses 1 · used by 2          │
          │ provides GameEngine                  │
          │ ✗ domain-pure, layers, via-contracts │
          └──────────────────────────────────────┘






      ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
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
          why: domain must not depend on transport, infra
          src/domain/poker/engine.ts:3  import x from "../src/infra/storage/table-repo.ts";
        ✗ layers: poker (domain) depends on storage (infra), an outer layer
          why: dependencies point inward: a module may use modules of its own layer or of an inner one (layers.orde…
      ←↑↓→ move · enter evidence · esc back · [ ] layer · ? help · q quit"
    `);
  });

  it("does not quit on esc in a zoom, and walks to a neighbour that becomes the new centre", async () => {
    const { view, hasQuit } = mount(110, 50);
    await until(view.lastFrame, "q quit");

    view.stdin.write("\r");
    view.stdin.write("\r");
    await until(view.lastFrame, "› poker");
    view.stdin.write("k");
    await until(view.lastFrame, "› application ›");
    view.stdin.write("\u001b");

    expect(hasQuit()).toBe(false);
  });
});

describe("GraphView with commands", () => {
  const commands = [
    { key: "e", label: "edit", help: "change it", asks: "what should change", isInFooter: true },
    { key: "u", label: "scan", help: "update the index", isInFooter: true },
  ];

  const mountWithCommands = (columns = 100) => {
    const calls: { key: string; text: string }[] = [];
    let quit = false;
    const view = renderAt(
      <GraphView
        {...pokerView()}
        title="arch"
        keys={{ hasFlows: true, hasRules: true, commands, quitLabel: "quit" }}
        onCommand={(call) => calls.push(call)}
        onOpen={() => {}}
        onQuit={() => {
          quit = true;
        }}
      />,
      columns,
      30,
    );
    mounted.push(view.unmount);
    return { view, calls, hasQuit: () => quit };
  };

  it("lists the commands in the footer and runs one that needs no input", async () => {
    const { view, calls } = mountWithCommands();
    const frame = await until(view.lastFrame, "? all keys");

    expect(frame).toContain(
      "e edit · u scan · f flows · r rules · enter zoom · ? all keys · q quit",
    );
    expect(frame).toContain("arch · discord-poker");

    view.stdin.write("U");
    await until(() => (calls.length > 0 ? "called" : ""), "called");

    expect(calls).toEqual([{ key: "u", text: "" }]);
  });

  it("asks for the text of a command, edits it and sends it with enter", async () => {
    const { view, calls } = mountWithCommands();
    await until(view.lastFrame, "? all keys");

    view.stdin.write("e");
    await until(view.lastFrame, "what should change: ");
    view.stdin.write("move storage");
    await until(view.lastFrame, "what should change: move storage▏");
    view.stdin.write("\u007f");
    await until(view.lastFrame, "move storag▏");
    view.stdin.write("e");
    await until(view.lastFrame, "move storage▏");
    view.stdin.write("\r");
    await until(() => (calls.length > 0 ? "called" : ""), "called");

    expect(calls).toEqual([{ key: "e", text: "move storage" }]);
  });

  it("goes back from the prompt with esc, and does not quit on esc in the map", async () => {
    const { view, calls, hasQuit } = mountWithCommands();
    await until(view.lastFrame, "? all keys");

    view.stdin.write("e");
    await until(view.lastFrame, "what should change: ");
    view.stdin.write("\u001b");
    await until(view.lastFrame, "? all keys");
    view.stdin.write("\u001b");
    view.stdin.write("j");

    expect(calls).toEqual([]);
    expect(hasQuit()).toBe(false);
  });

  it("explains the commands in the help", async () => {
    const { view } = mountWithCommands();
    await until(view.lastFrame, "? all keys");

    view.stdin.write("?");
    const help = await until(view.lastFrame, "update the index");

    expect(help).toContain("e                 change it");
    expect(help).toContain("q                 quit");
  });
});
