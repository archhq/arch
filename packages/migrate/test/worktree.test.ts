import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type FixtureRepo, createFixtureRepo, gitTestEnv } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import {
  SPEC_COMMIT_MESSAGE,
  createWorktree,
  git,
  mustGit,
  outputTail,
  removeWorktree,
  runShellCommand,
} from "../src/index.ts";

let repo: FixtureRepo;
afterEach(() => repo?.cleanup());

const env = gitTestEnv();

/** Two commands, so every shell has to start node as a child instead of turning into it. */
const HANGS = 'node -e "setTimeout(()=>{},60000)" && echo done';

const setUp = () => {
  repo = createFixtureRepo({
    ".gitignore": ".arch\n",
    "arch/spec.js": "export default { old: true };\n",
    "src/a.ts": "export const a = 1;\n",
  });
  repo.write({
    "arch/facts.json": '{"facts":true}\n',
    "staged.js": "export default { next: true };\n",
  });
  const baseSha = repo.git("rev-parse", "HEAD");
  return {
    root: repo.root,
    path: join(repo.root, ".arch", "worktrees", "m1"),
    branch: "arch/migrate-m1",
    baseSha,
    stagedSpec: join(repo.root, "staged.js"),
    env,
  };
};

const snapshot = () => ({
  status: repo.git("status", "--porcelain"),
  head: repo.git("rev-parse", "HEAD"),
  branch: repo.git("branch", "--show-current"),
  spec: readFileSync(join(repo.root, "arch", "spec.js"), "utf8"),
});

describe("createWorktree", () => {
  it("branches off the base, commits the new spec and the facts, and leaves the checkout alone", async () => {
    const input = setUp();
    const before = snapshot();

    const worktree = await createWorktree({ ...input, setup: [] });

    expect(snapshot()).toEqual(before);
    expect(readFileSync(join(input.path, "arch", "spec.js"), "utf8")).toBe(
      "export default { next: true };\n",
    );
    expect(readFileSync(join(input.path, "arch", "facts.json"), "utf8")).toBe('{"facts":true}\n');
    expect(mustGit(input.path, ["log", "-1", "--format=%s"], env)).toBe(SPEC_COMMIT_MESSAGE);
    expect(mustGit(input.path, ["rev-parse", "HEAD~1"], env)).toBe(input.baseSha);
    expect(worktree.specCommit).toBe(mustGit(input.path, ["rev-parse", "HEAD"], env));
    expect(mustGit(input.path, ["branch", "--show-current"], env)).toBe("arch/migrate-m1");
  });

  it("runs the setup commands in the worktree", async () => {
    const input = setUp();
    const seen: string[] = [];

    await createWorktree({
      ...input,
      setup: ["install", "build"],
      runCommand: async (command, options) => {
        seen.push(`${command}@${options.cwd}`);
        return { exitCode: 0, output: "", timedOut: false };
      },
    });

    expect(seen).toEqual([`install@${input.path}`, `build@${input.path}`]);
  });

  it("removes the worktree and the branch when setup fails, and says what failed", async () => {
    const input = setUp();
    const before = snapshot();

    await expect(
      createWorktree({
        ...input,
        setup: ["install"],
        runCommand: async () => ({ exitCode: 1, output: "a\nb\nno network", timedOut: false }),
      }),
    ).rejects.toThrow('setup command "install" failed with 1:\na\nb\nno network');

    expect(existsSync(input.path)).toBe(false);
    expect(git(repo.root, ["rev-parse", "--verify", "arch/migrate-m1"], env).ok).toBe(false);
    expect(snapshot()).toEqual(before);
  });

  it("says when setup timed out", async () => {
    const input = setUp();

    await expect(
      createWorktree({
        ...input,
        setup: ["slow"],
        runCommand: async () => ({ exitCode: null, output: "", timedOut: true }),
      }),
    ).rejects.toThrow('setup command "slow" timed out');
  });

  it("refuses a branch that already exists", async () => {
    const input = setUp();
    repo.git("branch", "arch/migrate-m1");

    await expect(createWorktree({ ...input, setup: [] })).rejects.toThrow("arch/migrate-m1");
  });
});

describe("removeWorktree", () => {
  it("keeps the branch of a finished migration and drops the one of an aborted migration", async () => {
    const input = setUp();
    await createWorktree({ ...input, setup: [] });

    removeWorktree({ ...input, deleteBranch: false });

    expect(existsSync(input.path)).toBe(false);
    expect(git(repo.root, ["rev-parse", "--verify", "arch/migrate-m1"], env).ok).toBe(true);

    await createWorktree({
      ...input,
      branch: "arch/migrate-m2",
      path: `${input.path}2`,
      setup: [],
    });
    removeWorktree({
      ...input,
      branch: "arch/migrate-m2",
      path: `${input.path}2`,
      deleteBranch: true,
    });
    expect(git(repo.root, ["rev-parse", "--verify", "arch/migrate-m2"], env).ok).toBe(false);
  });

  it("does not mind a worktree that is already gone", () => {
    const input = setUp();

    expect(() => removeWorktree({ ...input, deleteBranch: true })).not.toThrow();
  });
});

describe("runShellCommand", () => {
  it("returns the exit code and the output of both streams", async () => {
    const result = await runShellCommand(
      'node -e "console.log(1);console.error(2);process.exit(3)"',
      {
        cwd: process.cwd(),
        timeoutMs: 20_000,
      },
    );

    expect(result.exitCode).toBe(3);
    expect(result.output.replaceAll("\r", "")).toContain("1\n");
    expect(result.output).toContain("2");
    expect(result.timedOut).toBe(false);
  });

  it("stops a command that runs too long", async () => {
    const result = await runShellCommand(HANGS, {
      cwd: process.cwd(),
      timeoutMs: 200,
    });

    expect(result.timedOut).toBe(true);
    expect(result.exitCode).not.toBe(0);
  });

  it("stops a command when aborted", async () => {
    const controller = new AbortController();
    const running = runShellCommand(HANGS, {
      cwd: process.cwd(),
      timeoutMs: 60_000,
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 100);

    expect((await running).exitCode).not.toBe(0);
  });

  it("does not let a command run on when it was aborted before it started", async () => {
    const result = await runShellCommand(HANGS, {
      cwd: process.cwd(),
      timeoutMs: 60_000,
      signal: AbortSignal.abort(),
    });

    expect(result.exitCode).not.toBe(0);
  });

  it("reports a command that cannot start", async () => {
    const result = await runShellCommand("exit 0", {
      cwd: join(process.cwd(), "no-such-dir"),
      timeoutMs: 5000,
    });

    expect(result.exitCode).toBeNull();
    expect(result.output).toContain("ENOENT");
  });
});

describe("outputTail", () => {
  it("keeps the last lines and says it cut", () => {
    const text = Array.from({ length: 100 }, (_, index) => `line ${index}`).join("\n");

    expect(outputTail(text, 3)).toBe("…\nline 97\nline 98\nline 99");
    expect(outputTail("one\ntwo", 3)).toBe("one\ntwo");
  });
});

describe("createWorktree without a spec change", () => {
  it("still makes the spec commit, so every task is one commit after it", async () => {
    const input = setUp();
    repo.write({ "staged.js": "export default { old: true };\n" });

    await createWorktree({ ...input, setup: [] });

    expect(mustGit(input.path, ["log", "-1", "--format=%s"], env)).toBe(SPEC_COMMIT_MESSAGE);
    expect(mustGit(input.path, ["rev-parse", "HEAD~1"], env)).toBe(input.baseSha);
  });
});
