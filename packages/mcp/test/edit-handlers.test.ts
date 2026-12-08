import type { Impact, Patch, Violation } from "@arch/schema";
import { describe, expect, it } from "vitest";
import {
  type EditPorts,
  MAX_QUESTIONS,
  NO_USER_REPLY,
  TOOLS,
  createEditHandlers,
} from "../src/index.ts";

const violation: Violation = {
  id: "domain-pure:poker→storage",
  rule: "domain-pure",
  kind: "forbid",
  severity: "error",
  message: "poker depends on storage, which domain-pure forbids",
  why: "domain stays pure",
  evidence: [
    {
      kind: "edge",
      file: "src/domain/poker/engine.ts",
      line: 3,
      to: "src/infra/storage/table-repo.ts",
      text: "import x",
    },
  ],
};
const impact: Impact = {
  specOnly: false,
  violations: { added: [violation], resolved: [], kept: 1 },
  files: [{ file: "src/a.ts", from: "a", to: "b", reasons: ["moves from a to b"] }],
  modules: {
    added: ["b"],
    removed: [],
    renamed: [{ from: "x", to: "y" }],
    moved: [{ name: "a", from: "app", to: "core" }],
    depsChanged: [],
  },
  summary: "+1 violation, 0 resolved, 1 file to change, 3 modules changed",
};
const patch: Patch = { rationale: "r", ops: [{ op: "removeModule", name: "a" }] };

const ports = (overrides: Partial<EditPorts> = {}): EditPorts => ({
  facts: () => ({
    edges: [
      {
        from: "poker",
        to: "storage",
        evidence: [1, 2, 3].map((line) => ({
          file: "src/domain/poker/engine.ts",
          line,
          text: ` use ${line} `,
        })),
      },
    ],
    unmapped: ["src/main.ts"],
  }),
  violations: () => [violation],
  impact: () => ({ ok: true, impact }),
  propose: () => ({
    kind: "rejected",
    issues: ["ops[0]: nope"],
    subject: "patch",
    tool: "propose_spec_patch",
  }),
  ask: async () => "yes",
  ...overrides,
});

describe("edit tool handlers", () => {
  it("summarizes the facts with one evidence line per dependency, or all of a module's", async () => {
    const handlers = createEditHandlers(ports());

    expect((await handlers.get_facts!({})).text).toBe(
      "Dependencies between modules in the code:\npoker → storage (3 edges)\n    src/domain/poker/engine.ts:1  use 1\n    … 2 more\nFiles in no module: src/main.ts",
    );
    expect((await handlers.get_facts!({ module: "storage" })).text).toContain("engine.ts:3  use 3");
    expect((await handlers.get_facts!({ module: "ws" })).text).toBe(
      "Dependencies of ws in the code:\n  none",
    );
  });

  it("lists violations, or tries a patch and reports its impact or why it does not apply", async () => {
    const handlers = createEditHandlers(ports());

    expect((await handlers.check_rules!({})).text).toBe(
      "1 violation:\n- [error] domain-pure: poker depends on storage, which domain-pure forbids (src/domain/poker/engine.ts:3; why: domain stays pure)",
    );
    expect((await handlers.check_rules!({ patch })).text).toMatchInlineSnapshot(`
      "Impact: +1 violation, 0 resolved, 1 file to change, 3 modules changed
      New violations:
      - [error] domain-pure: poker depends on storage, which domain-pure forbids (src/domain/poker/engine.ts:3; why: domain stays pure)
      Files to change:
      - src/a.ts: moves from a to b
      Modules added: b
      Modules renamed: x → y
      Modules moved: a app → core"
    `);
    const failing = createEditHandlers(
      ports({ impact: () => ({ ok: false, issues: ["ops[0]: nope"] }) }),
    );
    expect(await failing.check_rules!({ patch })).toEqual({
      text: "The patch does not apply:\n- ops[0]: nope",
      isError: true,
    });
  });

  it("says when there are no facts yet", async () => {
    const handlers = createEditHandlers(
      ports({ facts: () => undefined, violations: () => undefined }),
    );

    expect((await handlers.get_facts!({})).text).toMatch(/^There are no facts yet/);
    expect((await handlers.check_rules!({})).text).toMatch(/^There are no facts yet/);
  });

  it("sends a rejected patch back with what to fix", async () => {
    expect(await createEditHandlers(ports()).propose_spec_patch!(patch)).toEqual({
      text: "The patch is rejected. Fix these and call propose_spec_patch again:\n- ops[0]: nope",
      isError: true,
    });
  });

  it("relays at most three questions, and tells the agent to decide when no user is there", async () => {
    const handlers = createEditHandlers(ports({ ask: async () => undefined }));
    const answers = [];
    for (let index = 0; index <= MAX_QUESTIONS; index++)
      answers.push(await handlers.ask_user!({ question: "q?" }));

    expect(answers.slice(0, MAX_QUESTIONS)).toEqual(
      Array(MAX_QUESTIONS).fill({ text: NO_USER_REPLY }),
    );
    expect(answers[MAX_QUESTIONS]).toMatchObject({ isError: true });
    expect(
      (await createEditHandlers(ports()).ask_user!({ question: "q?", options: ["yes"] })).text,
    ).toBe("The user answered: yes");
  });

  it("registers the edit tools", () => {
    expect(Object.keys(TOOLS)).toEqual(
      expect.arrayContaining(["get_facts", "check_rules", "propose_spec_patch", "ask_user"]),
    );
  });
});
