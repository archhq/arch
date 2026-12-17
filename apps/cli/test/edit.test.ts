import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadSpec } from "@arch/spec";
import { openStore, projectStatePath } from "@arch/store";
import { type FixtureRepo, withDeliberateViolation, discordPokerRepo } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const COMMENT = "// discord-poker, kept by hand";
const goodPatch = {
  rationale: "keep the domain pure by moving storage into it",
  ops: [
    { op: "moveModule", name: "storage", layer: "domain" },
    { op: "setDeps", module: "poker", deps: ["storage"] },
  ],
};
const badPatch = { rationale: "drop poker", ops: [{ op: "removeModule", name: "poker" }] };

type Call = { tool: string; args: Record<string, unknown> };
const editRun = (...calls: Call[]) => ({
  match: { kind: "edit" as const },
  calls,
  message: "done",
});
const propose = (patch: Record<string, unknown>): Call => ({
  tool: "propose_spec_patch",
  args: patch,
});

const setUp = (...runs: ReturnType<typeof editRun>[]) => {
  repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
  writeTruthfulFacts(repo);
  writeFileSync(
    join(repo.root, "arch", "spec.js"),
    `${COMMENT}\n${readFileSync(join(repo.root, "arch", "spec.js"), "utf8")}`,
  );
  t = testContext({ cwd: repo.root });
  fakeProvidersJson(t);
  t.script({ runs });
};

const latestProposal = async () => {
  const store = openStore(projectStatePath(repo.root));
  try {
    return await store.proposals.latest();
  } finally {
    store.close();
  }
};

describe("arch edit", () => {
  it("sends an invalid patch back with the errors, then applies the fixed one and keeps the comments", async () => {
    setUp(
      editRun(
        { tool: "get_spec", args: {} },
        { tool: "get_facts", args: {} },
        { tool: "check_rules", args: { patch: goodPatch } },
        { tool: "ask_user", args: { question: "Move storage?", options: ["yes", "no"] } },
        propose(badPatch),
        propose(goodPatch),
      ),
    );

    expect(await t.run("edit", "keep the domain pure", "--yes")).toBe(0);

    const source = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");
    expect(source.startsWith(COMMENT)).toBe(true);
    const loaded = await loadSpec(join(repo.root, "arch", "spec.js"));
    expect(loaded.ok && loaded.spec.modules.storage?.layer).toBe("domain");
    expect(t.stdout()).toContain("1. move module storage to domain");
    expect(t.stdout()).toContain(
      "Impact: +0 violations, 3 resolved, 0 files to change, 2 modules changed",
    );
    expect(t.stdout()).toContain("✓ Updated arch/spec.js: +0 violations, 3 resolved");
    const events = t.fakes
      .flatMap((fake) => fake.calls)
      .filter((call) => call.task.kind === "edit");
    expect(events).toHaveLength(1);
    expect(events[0]!.task.prompt).toContain("The user asks:\nkeep the domain pure");
    expect(events[0]!.task.prompt).toContain("domain-pure: poker depends on storage");
    expect((await latestProposal())?.status).toBe("approved");
  });

  it("approves and migrates without touching arch/spec.js, and says when no code has to move", async () => {
    setUp(editRun(propose(goodPatch)));
    const before = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");

    expect(await t.run("edit", "keep the domain pure", "--yes", "--migrate")).toBe(0);

    expect(t.stdout()).toContain("Nothing to migrate: the code already matches the spec.");
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toBe(before);
    expect((await latestProposal())?.status).toBe("approved");
  });

  it("accepts a patch with no ops when only the code has to change", async () => {
    setUp(editRun(propose({ rationale: "domain imports notify, the spec is right", ops: [] })));

    expect(await t.run("edit", "fix domain-pure", "--yes")).toBe(0);

    expect(t.stdout()).toContain("Changes to arch/spec.js (0 ops)");
    expect((await latestProposal())?.status).toBe("approved");
  });

  it("gives up after three invalid patches and lists the last problems", async () => {
    setUp(editRun(propose(badPatch), propose(badPatch), propose(badPatch), propose(goodPatch)));

    expect(await t.run("edit", "drop poker", "--yes")).toBe(1);

    expect(t.stderr()).toContain(
      "arch: the edit agent did not propose a valid patch after 3 attempts",
    );
    expect(t.stderr()).toContain('ops[0]: module "poker" is still referenced by');
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toContain('"layer": "infra"');
    expect(await latestProposal()).toBeUndefined();
  });

  it("writes nothing outside a terminal without --yes, and keeps the proposal pending", async () => {
    setUp(editRun(propose(goodPatch)));
    const before = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");

    expect(await t.run("edit", "keep the domain pure")).toBe(1);

    expect(t.stderr()).toContain('Nothing written. Run arch edit --yes "…" to apply it');
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toBe(before);
    const proposal = await latestProposal();
    expect(proposal?.status).toBe("pending");
    expect(proposal?.impact).toMatchObject({
      violations: { kept: expect.any(Number) },
      modules: { moved: [{ name: "storage" }] },
    });
  });

  it("needs a prompt, and works on the spec alone before the first scan", async () => {
    setUp(
      editRun(
        propose({
          rationale: "bots",
          ops: [{ op: "addModule", name: "bots", layer: "application", path: "src/app/bots" }],
        }),
      ),
    );

    expect(await t.run("edit")).toBe(2);
    expect(t.stderr()).toContain("arch: say what to change");

    writeFileSync(join(repo.root, "arch", "facts.json"), "");
    expect(existsSync(join(repo.root, "arch", "facts.json"))).toBe(true);
    expect(await t.run("edit", "add bots", "--yes")).toBe(0);
    expect(t.stdout()).toContain("no facts yet, so no violations or files, 1 module changed");
  });
});
