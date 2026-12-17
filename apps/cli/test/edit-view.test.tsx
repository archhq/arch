import { buildGraph, diffViews } from "@arch/graph";
import { specImpact } from "@arch/rules";
import { Patch } from "@arch/schema";
import { applyPatch } from "@arch/spec";
import { afterEach, describe, expect, it } from "vitest";
import { editReviewRows } from "@/features/edit/lib/edit-review-rows.ts";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { ProposalView } from "@/views/edit/proposal-view.tsx";
import { QuestionView } from "@/views/edit/question-view.tsx";
import { renderAt, trimFrame } from "./render-at.tsx";
import { until } from "./until.ts";
import { pokerViewFacts, pokerViewSpec } from "./view-fixture.ts";

const patch = Patch.parse({
  rationale: "Keep the domain pure: storage moves into the domain and poker declares it.",
  ops: [
    { op: "moveModule", name: "storage", layer: "domain" },
    { op: "setDeps", module: "poker", deps: ["storage"] },
    {
      op: "addModule",
      name: "bots",
      layer: "application",
      path: "src/app/bots",
      consumes: ["GameEngine"],
    },
  ],
});
const applied = applyPatch(pokerViewSpec, patch);
if (!applied.ok) throw new Error("fixture patch does not apply");
const impact = specImpact({
  before: pokerViewSpec,
  after: applied.spec,
  facts: pokerViewFacts,
  unmapped: "warn",
});
const rows = editReviewRows(patch, impact, "arch/spec.js was rewritten from scratch");

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

const views = diffViews(buildGraph({ spec: pokerViewSpec }), buildGraph({ spec: applied.spec }));

const review = (columns: number, rowsOnScreen = 40) => {
  const decisions: EditDecision[] = [];
  const view = renderAt(
    <ProposalView
      views={views}
      request="keep the domain pure"
      rationale={patch.rationale}
      impact={impact.summary}
      tasks={[
        { key: "T1", title: "Move storage into the domain", dependsOn: [] },
        { key: "T2", title: "Add the bots module", dependsOn: ["T1"] },
      ]}
      onDecide={(decision) => decisions.push(decision)}
    />,
    columns,
    rowsOnScreen,
  );
  mounted.push(view.unmount);
  return { view, decisions };
};

describe("editReviewRows", () => {
  it("lists the rationale, the ops and the impact for a terminal without a screen", () => {
    const text = rows.map((row) => row.text);

    expect(text).toContain("Changes to arch/spec.js (3 ops)");
    expect(text).toContain("  1. move module storage to domain");
    expect(text).toContain(
      "Impact: +0 violations, 3 resolved, 0 files to change, 3 modules changed",
    );
  });
});

describe("ProposalView", () => {
  it("shows the request, what changes, and the graph as it will be after", async () => {
    const { view } = review(110);
    const frame = await until(view.lastFrame, "esc discard");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch edit › keep the domain pure
      Keep the domain pure: storage moves into the domain and poker declares it.
      module bots added
      module storage moved from infra to domain
      module poker changed: deps
      dependency bots → poker added
      dependency poker → storage added
      Plan · 2 tasks, run in a branch of their own
        T1  Move storage into the domain
        T2  Add the bots module  (after T1)
      Before and after · +0 violations, 3 resolved, 0 files to change, 3 modules changed
      ──────────────────────────────────────────────────────────────────────────────────────────────────── transport

                 ┌───────┐      ┌─────────┐
                 │  ws   │      │ discord │
                 └───────┘      └─────────┘
                        ▲
                        └─┐
                          │
                          │
      ────────────────────│───────────────────────────────────────────────────────────────────────────── application
                          │
          ┌───────┐      ┌┴────────┐      ┌───────┐
          │ lobby │      │ session │      │ bots  │
          └─────┬┬┘      └────────┬┘      └┬──────┘
                ││                │        │
                ││                │        │
                └┼────────────────┼─┐      │
                 └┐               └┐│    ┌─┘
      ────────────│────────────────││────│─────────────────────────────────────────────────────────────────── domain
                  ▼                ▼▼    ▼
                 ┌─────────┐      ┌───────┐
                 │ storage │◀─────┤ poker │
                 └─────────┘      └───────┘




      a approve & apply · r refine · d after/before/together · ←↑↓→ pan · esc discard"
    `);
  });

  it("switches between together, before and after, and pans", async () => {
    const { view } = review(110);
    await until(view.lastFrame, "Before and after");

    view.stdin.write("d");
    await until(view.lastFrame, "Before ·");
    view.stdin.write("d");
    await until(view.lastFrame, "After ·");
    view.stdin.write("d");
    const again = await until(view.lastFrame, "Before and after");

    expect(again).toContain("arch edit › keep the domain pure");
  });

  it("approves with a, discards with q or esc and sends a refinement with r", async () => {
    const { view, decisions } = review(100);
    await until(view.lastFrame, "esc discard");
    const decided = (count: number) =>
      until(() => (decisions.length >= count ? "done" : ""), "done");
    view.stdin.write("a");
    await decided(1);
    view.stdin.write("q");
    await decided(2);
    view.stdin.write("\u001b");
    await decided(3);
    view.stdin.write("r");
    await until(view.lastFrame, "enter send");
    view.stdin.write("split bots");
    await until(view.lastFrame, "change: split bots");
    view.stdin.write("\u007f");
    await until(view.lastFrame, "change: split bot▏");
    view.stdin.write("s");
    await until(view.lastFrame, "change: split bots▏");
    view.stdin.write("\r");
    await decided(4);

    expect(decisions).toEqual([
      { kind: "approve" },
      { kind: "discard" },
      { kind: "discard" },
      { kind: "change", feedback: "split bots" },
    ]);
  });
});

describe("QuestionView", () => {
  const ask = (options: string[]) => {
    const answers: (string | undefined)[] = [];
    const view = renderAt(
      <QuestionView
        question="Split lobby into rooms and matchmaking?"
        options={options}
        onAnswer={(answer) => answers.push(answer)}
      />,
      80,
      12,
    );
    mounted.push(view.unmount);
    return { view, answers };
  };

  it("lets the user pick an option with the arrows", async () => {
    const { view, answers } = ask(["yes, two modules", "no, keep one"]);
    const frame = await until(view.lastFrame, "esc let the agent decide");
    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch edit · the agent asks
      Split lobby into rooms and matchmaking?
      › 1. yes, two modules
        2. no, keep one
      answer: ▏
      ↑↓ choose · or type your own answer · enter answer · esc let the agent decide"
    `);

    view.stdin.write("\u001b[B");
    await until(view.lastFrame, "› 2. no, keep one");
    view.stdin.write("\r");
    await until(() => (answers.length > 0 ? "done" : ""), "done");

    expect(answers).toEqual(["no, keep one"]);
  });

  it("takes a typed answer, and lets the agent decide on esc", async () => {
    const { view, answers } = ask([]);
    await until(view.lastFrame, "type your answer");
    view.stdin.write("\r");
    await until(view.lastFrame, "type your answer");
    view.stdin.write("rooms only");
    await until(view.lastFrame, "answer: rooms only");
    view.stdin.write("\r");
    await until(() => (answers.length > 0 ? "done" : ""), "done");
    view.stdin.write("\u001b");
    await until(() => (answers.length > 1 ? "done" : ""), "done");

    expect(answers).toEqual(["rooms only", undefined]);
  });
});
