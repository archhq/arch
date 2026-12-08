import { Spec } from "@arch/schema";
import { checkRules } from "@arch/rules";
import { discordPokerSpec } from "@arch/testkit";
import { render } from "ink-testing-library";
import { describe, expect, it } from "vitest";
import { REVIEW_FOOTER, reviewAction } from "@/features/init/lib/review-keymap.ts";
import { reviewRows } from "@/features/init/lib/review-rows.ts";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { InitReviewView } from "@/views/init/init-review-view.tsx";
import { until } from "./until.ts";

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

describe("reviewAction", () => {
  it("maps review keys case-insensitively, with arrows like j and k", () => {
    expect(reviewAction("review", "A", {})).toEqual({ type: "write" });
    expect(reviewAction("review", "r", {})).toEqual({ type: "refine" });
    expect(reviewAction("review", "", { escape: true })).toEqual({ type: "discard" });
    expect(reviewAction("review", "", { downArrow: true })).toEqual({ type: "scroll", by: 1 });
    expect(reviewAction("review", "", { upArrow: true })).toEqual({ type: "scroll", by: -1 });
    expect(reviewAction("review", "x", {})).toEqual({ type: "none" });
  });

  it("edits the feedback text in feedback mode", () => {
    expect(reviewAction("feedback", "a", {})).toEqual({ type: "type", text: "a" });
    expect(reviewAction("feedback", "", { backspace: true })).toEqual({ type: "erase" });
    expect(reviewAction("feedback", "", { return: true })).toEqual({ type: "send" });
    expect(reviewAction("feedback", "", { escape: true })).toEqual({ type: "back" });
    expect(reviewAction("feedback", "c", { ctrl: true })).toEqual({ type: "none" });
  });
});

describe("InitReviewView", () => {
  const mount = () => {
    const decisions: ReviewDecision[] = [];
    const view = render(
      <InitReviewView rows={rows} onDecide={(decision) => decisions.push(decision)} />,
    );
    return { view, decisions };
  };

  it("shows the draft with its keys and writes on a", async () => {
    const { view, decisions } = mount();
    await until(view.lastFrame, REVIEW_FOOTER);

    view.stdin.write("a");
    await until(() => (decisions.length > 0 ? "decided" : ""), "decided");

    expect(view.lastFrame()).toContain("discord-poker: 4 layers");
    expect(decisions).toEqual([{ kind: "write" }]);
    view.unmount();
  });

  it("asks for feedback on r and sends it on enter", async () => {
    const { view, decisions } = mount();
    await until(view.lastFrame, REVIEW_FOOTER);

    view.stdin.write("r");
    await until(view.lastFrame, "change: ");
    view.stdin.write("mergex");
    await until(view.lastFrame, "change: mergex");
    view.stdin.write("\u007f");
    await until(view.lastFrame, "change: merge▏");
    view.stdin.write("\r");
    await until(() => (decisions.length > 0 ? "decided" : ""), "decided");

    expect(decisions).toEqual([{ kind: "refine", feedback: "merge" }]);
    view.unmount();
  });

  it("goes back from feedback with esc and discards with q", async () => {
    const { view, decisions } = mount();
    await until(view.lastFrame, REVIEW_FOOTER);

    view.stdin.write("r");
    await until(view.lastFrame, "change: ");
    view.stdin.write("\r");
    view.stdin.write("\u001b");
    await until(view.lastFrame, REVIEW_FOOTER);
    view.stdin.write("j");
    view.stdin.write("q");
    await until(() => (decisions.length > 0 ? "decided" : ""), "decided");

    expect(decisions).toEqual([{ kind: "discard" }]);
    view.unmount();
  });
});
