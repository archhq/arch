import type { Facts, Violation } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { type GatePorts, type GateStage, runGates } from "../src/index.ts";

const task = { id: "T1", files: ["src/app/**"], ruleIds: ["via-contracts"] };
const facts: Facts = { version: 1, files: {}, edges: [] };
const bad: Violation = {
  id: "v",
  rule: "via-contracts",
  kind: "onlyThroughContracts",
  severity: "error",
  message: "no contract",
  why: "w",
  evidence: [
    { kind: "edge", file: "src/app/a.ts", line: 1, to: "src/infra/b.ts", text: "import b" },
  ],
};

const ports = (overrides: Partial<GatePorts> = {}) => {
  const stages: GateStage[] = [];
  const commands: string[] = [];
  const base: GatePorts = {
    changedFiles: async () => ["src/app/a.ts"],
    scan: async () => ({ ok: true, facts }),
    violations: () => [],
    runCommand: async (command) => {
      commands.push(command);
      return { exitCode: 0, output: "", timedOut: false };
    },
    cwd: "/w",
    onStage: (stage) => stages.push(stage),
  };
  return { ports: { ...base, ...overrides }, stages, commands };
};

const run = { task, before: [bad], commands: [{ id: "tests", run: "pnpm test", timeoutSec: 5 }] };

describe("runGates", () => {
  it("passes through every stage and runs the project's commands last", async () => {
    const { ports: p, stages, commands } = ports();

    const outcome = await runGates(run, p);

    expect(outcome.result.passed).toBe(true);
    expect(outcome.result.checks.map((entry) => entry.id)).toEqual([
      "files",
      "scan",
      "rules",
      "regressions",
      "commands",
    ]);
    expect(outcome.facts).toBe(facts);
    expect(stages).toEqual(["files", "scan", "rules", "commands"]);
    expect(commands).toEqual(["pnpm test"]);
  });

  it("stops at a file outside the task and scans nothing", async () => {
    const { ports: p, stages } = ports({ changedFiles: async () => ["src/infra/b.ts"] });

    const outcome = await runGates(run, p);

    expect(outcome.result.checks.map((entry) => entry.id)).toEqual(["files"]);
    expect(stages).toEqual(["files"]);
    expect(outcome.facts).toBeUndefined();
  });

  it("stops when the scan fails", async () => {
    const { ports: p, commands } = ports({
      scan: async () => ({ ok: false, error: "rate limited" }),
    });

    const outcome = await runGates(run, p);

    expect(outcome.result.feedback).toContain("scan: the changed files could not be scanned");
    expect(commands).toEqual([]);
  });

  it("does not run the commands while the rules fail, and keeps the facts it scanned", async () => {
    const { ports: p, commands } = ports({ violations: () => [bad] });

    const outcome = await runGates(run, p);

    expect(outcome.result.checks.find((entry) => entry.id === "rules")?.ok).toBe(false);
    expect(outcome.result.checks.find((entry) => entry.id === "regressions")?.ok).toBe(true);
    expect(commands).toEqual([]);
    expect(outcome.facts).toBe(facts);
  });

  it("fails on a violation the task added in another file, even when its own rules pass", async () => {
    const other: Violation = {
      ...bad,
      rule: "no-cycles",
      evidence: [
        { kind: "edge", file: "src/other/x.ts", line: 2, to: "src/other/y.ts", text: "import y" },
      ],
    };
    const { ports: p } = ports({ violations: () => [other] });

    const outcome = await runGates({ ...run, before: [] }, p);

    expect(outcome.result.checks.find((entry) => entry.id === "regressions")?.ok).toBe(false);
    expect(outcome.result.checks.find((entry) => entry.id === "rules")?.ok).toBe(true);
  });

  it("runs every command and reports the ones that failed", async () => {
    const { ports: p } = ports({
      runCommand: async (command) => ({
        exitCode: command === "pnpm test" ? 1 : 0,
        output: "1 failed",
        timedOut: false,
      }),
    });

    const outcome = await runGates(
      {
        ...run,
        commands: [
          { id: "types", run: "pnpm types", timeoutSec: 5 },
          { id: "tests", run: "pnpm test", timeoutSec: 5 },
        ],
      },
      p,
    );

    expect(outcome.result.passed).toBe(false);
    expect(outcome.result.feedback).toContain("commands: tests failed");
  });

  it("stops running commands once aborted", async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    const { ports: p } = ports({
      signal: controller.signal,
      runCommand: async (command) => {
        seen.push(command);
        controller.abort();
        return { exitCode: null, output: "", timedOut: false };
      },
    });

    await runGates(
      {
        ...run,
        commands: [
          { id: "a", run: "a", timeoutSec: 5 },
          { id: "b", run: "b", timeoutSec: 5 },
        ],
      },
      p,
    );

    expect(seen).toEqual(["a"]);
  });
});
