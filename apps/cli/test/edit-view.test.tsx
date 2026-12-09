import { specImpact } from "@arch/rules";
import { Patch } from "@arch/schema";
import { applyPatch } from "@arch/spec";
import { afterEach, describe, expect, it } from "vitest";
import { editReviewRows } from "@/features/edit/lib/edit-review-rows.ts";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { EditReviewView } from "@/views/edit/edit-review-view.tsx";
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

const review = (columns: number, rowsOnScreen = 30) => {
  const decisions: EditDecision[] = [];
  const view = renderAt(
    <EditReviewView rows={rows} onDecide={(decision) => decisions.push(decision)} />,
    columns,
    rowsOnScreen,
  );
  mounted.push(view.unmount);
  return { view, decisions };
};

describe("EditReviewView", () => {
  it("shows the rationale, the ops and the impact at 120 columns", async () => {
    const { view } = review(120);
    const frame = await until(view.lastFrame, "q/esc discard");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch edit · review the proposed change
      Keep the domain pure: storage moves into the domain and poker declares it.
      Changes to arch/spec.js (3 ops)
        1. move module storage to domain
        2. set deps of poker to storage
        3. add module bots in application at src/app/bots
      Impact: +0 violations, 3 resolved, 0 files to change, 3 modules changed
      ✓ Resolved (3)
        domain-pure: poker depends on storage, which domain-pure forbids  src/domain/poker/engine.ts:3
        layers: poker (domain) depends on storage (infra), an outer layer  src/domain/poker/engine.ts:3
        via-contracts: poker uses storage without a contract between them or a declared dependency  src/domain/poker/engine.t…
      Modules
        added: bots
        moved: storage infra → domain
        with other dependencies: poker
      ! arch/spec.js was rewritten from scratch
      a apply · m approve & migrate · d diff · c change · ↑↓/jk scroll · q/esc discard"
    `);
  });

  it("truncates lines and scrolls at 80 columns", async () => {
    const { view } = review(80, 8);
    await until(view.lastFrame, "q/esc discard");
    view.stdin.write("j");
    const frame = await until(view.lastFrame, "3. add module bots");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch edit · review the proposed change
      Changes to arch/spec.js (3 ops)
        1. move module storage to domain
        2. set deps of poker to storage
        3. add module bots in application at src/app/bots
      a apply · m approve & migrate · d diff · c change · ↑↓/jk scroll · q/esc discard"
    `);
  });

  it("applies with a, discards with q or esc, opens the diff with d and sends a change with c", async () => {
    const { view, decisions } = review(100);
    await until(view.lastFrame, "q/esc discard");
    const decided = (count: number) =>
      until(() => (decisions.length >= count ? "done" : ""), "done");
    view.stdin.write("a");
    await decided(1);
    view.stdin.write("q");
    await decided(2);
    view.stdin.write("\u001b");
    await decided(3);
    view.stdin.write("d");
    await decided(4);
    view.stdin.write("c");
    await until(view.lastFrame, "enter send");
    view.stdin.write("split bots");
    await until(view.lastFrame, "change: split bots");
    view.stdin.write("\u007f");
    await until(view.lastFrame, "change: split bot▏");
    view.stdin.write("s");
    await until(view.lastFrame, "change: split bots▏");
    view.stdin.write("\r");
    await decided(5);

    expect(decisions).toEqual([
      { kind: "apply" },
      { kind: "discard" },
      { kind: "discard" },
      { kind: "diff" },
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
