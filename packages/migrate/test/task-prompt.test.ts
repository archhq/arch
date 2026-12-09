import { Plan, Spec } from "@arch/schema";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROMPT_BUDGET,
  buildTaskPrompt,
  estimateTokens,
  taskOwnsFile,
} from "../src/index.ts";
import { pokerFacts } from "./fixture.ts";
import { discordPokerSpec } from "@arch/testkit";

const spec = Spec.parse({
  ...discordPokerSpec,
  rules: discordPokerSpec.rules.map((rule) =>
    rule.id === "via-contracts" ? { ...rule, why: "modules talk through contracts" } : rule,
  ),
  contracts: {
    ...discordPokerSpec.contracts,
    TableStore: { owner: "application", methods: ["load", "save", "listOpen"] },
  },
});
const lobbyEdges = pokerFacts.edges.filter((edge) => edge.from.startsWith("src/app/lobby"));

const task = (extra: Record<string, unknown> = {}) =>
  Plan.parse({
    tasks: [
      {
        id: "T3",
        title: "lobby uses TableStore",
        goal: "module lobby uses contract TableStore instead of module storage",
        ruleIds: ["via-contracts", "layers"],
        files: ["src/app/lobby/**"],
        resolves: lobbyEdges.slice(0, 2).map((edge) => ({ from: edge.from, line: edge.line })),
        ...extra,
      },
    ],
  }).tasks[0]!;

describe("buildTaskPrompt", () => {
  it("states the goal, the done condition, the rules with why, the evidence and the allowed files", () => {
    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: task(),
      position: 3,
      total: 5,
    });

    expect(prompt).toContain("Task T3 of 5");
    expect(prompt).toContain(
      "Goal: module lobby uses contract TableStore instead of module storage",
    );
    expect(prompt).toContain("rules via-contracts and layers pass for the files of this task");
    expect(prompt).toContain(
      "Contract TableStore (owner layer: application): load, save, listOpen",
    );
    expect(prompt).toContain("Rule via-contracts. Why: modules talk through contracts");
    expect(prompt).toContain(
      `${lobbyEdges[0]!.from}:${lobbyEdges[0]!.line}  ${lobbyEdges[0]!.text}`,
    );
    expect(prompt).toContain("Files you may change: src/app/lobby/**");
    expect(
      prompt.trimEnd().endsWith("Call check_rules before you finish, then report_task_done."),
    ).toBe(true);
  });

  it("gives the fix role what failed", () => {
    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: task(),
      position: 1,
      total: 1,
      feedback: "no-cycles: lobby → persistence → lobby",
    });

    expect(prompt).toContain(
      "The last attempt did not pass:\nno-cycles: lobby → persistence → lobby",
    );
  });

  it("cuts evidence lines to fit a small budget and says how many it left out", () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      from: lobbyEdges[0]!.from,
      line: index + 1,
    }));
    const big = task({ resolves: many });

    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: big,
      position: 1,
      total: 1,
      budgetTokens: 300,
    });

    expect(prompt).toContain("… and 55 more edges, see check_rules");
    expect(estimateTokens(prompt)).toBeLessThanOrEqual(300);
  });

  it("keeps every edge when the budget allows", () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      from: lobbyEdges[0]!.from,
      line: index + 1,
    }));

    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: task({ resolves: many }),
      position: 1,
      total: 1,
      budgetTokens: DEFAULT_PROMPT_BUDGET,
    });

    expect(prompt).not.toContain("more edges");
  });

  it("drops contract members when even the short evidence list is too long", () => {
    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: task(),
      position: 1,
      total: 1,
      budgetTokens: 1,
    });

    expect(prompt).toContain("Contract TableStore (owner layer: application)\n");
  });

  it("names no contracts, rules or edges when the task has none", () => {
    const prompt = buildTaskPrompt({
      spec,
      facts: pokerFacts,
      task: task({
        ruleIds: [],
        resolves: [],
        goal: "tidy",
        title: "tidy",
        files: ["src/infra/**"],
      }),
      position: 1,
      total: 1,
    });

    expect(prompt).not.toContain("Edges to remove");
    expect(prompt).not.toContain("Rule ");
    expect(prompt).toContain("Done when: and no violation");
  });
});

describe("taskOwnsFile", () => {
  it("matches the files a task may change", () => {
    expect(taskOwnsFile({ files: ["src/app/lobby/**"] }, "src/app/lobby/index.ts")).toBe(true);
    expect(taskOwnsFile({ files: ["src/app/lobby/**"] }, "src/app/session/save.ts")).toBe(false);
  });
});
