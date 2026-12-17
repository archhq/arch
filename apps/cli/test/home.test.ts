import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Spec } from "@arch/schema";
import { providersPath } from "@arch/store";
import {
  type FixtureRepo,
  discordPokerRepo,
  discordPokerSpec,
  withDeliberateViolation,
} from "@arch/testkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ViewerExit } from "@/app/runners/view/launch-viewer.tsx";
import { failureNotice, outputNotice } from "@/features/home/lib/command-notice.ts";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { createPokerProject, truthfulScanRuns, writeTruthfulFacts } from "./poker-project.ts";

const exits: ViewerExit[] = [];
const shown: { notice?: string; state: unknown }[] = [];
vi.mock("@/app/runners/view/launch-viewer.tsx", () => ({
  launchViewer: async (data: { notice?: string }, state: unknown) => {
    shown.push({ ...(data.notice ? { notice: data.notice } : {}), state });
    return exits.shift();
  },
}));

let t: TestEnv;
let repo: FixtureRepo;
beforeEach(() => {
  exits.length = 0;
  shown.length = 0;
});
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const call = (key: string, text = ""): ViewerExit => ({
  call: { key, text },
  state: { screen: "graph" },
});

const setUp = (options: { facts?: boolean; answers?: unknown[]; providers?: boolean } = {}) => {
  repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
  if (options.facts !== false) writeTruthfulFacts(repo);
  t = testContext({
    cwd: repo.root,
    interactive: false,
    answers: (options.answers ?? []) as never,
  });
  if (options.providers !== false) fakeProvidersJson(t);
  t.ctx.interactive = false;
};

const home = async () => {
  const { runHome } = await import("@/app/runners/home/run-home.ts");
  return runHome(t.ctx);
};

describe("notices", () => {
  it("shows the first and last line of what a command printed", () => {
    expect(outputNotice("")).toBeUndefined();
    expect(outputNotice("  one  \n")).toBe("one");
    expect(outputNotice("a\nb\n")).toBe("a · b");
    expect(outputNotice("head\nmiddle\nmore\ntail\n")).toBe("head · tail");
  });

  it("puts the hint after the message and drops the arch: prefix", () => {
    expect(failureNotice({ message: "arch: no luck", hint: "try\nagain" })).toBe(
      "no luck — try again",
    );
  });
});

describe("arch without arguments", () => {
  it("shows the graph of an indexed project and quits on q", async () => {
    setUp();
    exits.push(undefined);

    expect(await home()).toBe(0);

    expect(shown).toHaveLength(1);
    expect(shown[0]!.notice).toBeUndefined();
  });

  it("sets up a provider first when there is none, then goes on", async () => {
    setUp({ providers: false });

    exits.push(undefined);

    expect(await home()).toBe(0);

    expect(existsSync(providersPath(t.ctx.paths))).toBe(true);
  });

  it("indexes the code when there are no facts, and says so", async () => {
    setUp({ facts: false });
    t.script({ runs: truthfulScanRuns(repo, Spec.parse(discordPokerSpec)) });
    exits.push(undefined);

    expect(await home()).toBe(0);

    expect(existsSync(join(repo.root, "arch", "facts.json"))).toBe(true);
    expect(shown[0]!.notice).toMatch(/^Indexed 9 files: 13 dependencies$/);
  });

  it("offers to draft the architecture when there is no spec, and stops if declined", async () => {
    setUp({ answers: [false] });
    repo.write({ "arch/spec.js": "" });
    const { rmSync } = await import("node:fs");
    rmSync(join(repo.root, "arch", "spec.js"));

    expect(await home()).toBe(130);

    expect(shown).toEqual([]);
    expect(existsSync(join(repo.root, "arch", "spec.js"))).toBe(false);
  });

  it("runs the edit command with the prompt, shows what it printed and shows the graph again", async () => {
    setUp();
    t.script({
      runs: [
        {
          match: { kind: "edit" },
          calls: [
            {
              tool: "propose_spec_patch",
              args: {
                rationale: "keep the domain pure",
                ops: [
                  { op: "moveModule", name: "storage", layer: "domain" },
                  { op: "setDeps", module: "poker", deps: ["storage"] },
                ],
              },
            },
          ],
        },
      ],
    });
    exits.push(call("e", "keep the domain pure"), undefined);

    expect(await home()).toBe(0);

    expect(shown).toHaveLength(2);
    expect(shown[1]!.notice).toContain("keep the domain pure");
    const prompts = t.fakes.flatMap((fake) => fake.calls).map((entry) => entry.task.prompt);
    expect(prompts[0]).toContain("The user asks:\nkeep the domain pure");
  });

  it("shows a failed command as a notice instead of leaving", async () => {
    setUp();
    exits.push(call("e", "do something"), undefined);

    expect(await home()).toBe(0);

    expect(shown[1]!.notice).toMatch(/no scripted run|did not propose a valid patch/);
  });

  it("keeps the screen and the selection across commands", async () => {
    setUp();
    exits.push({ call: { key: "u", text: "" }, state: { screen: "rules" } }, undefined);
    t.script({ runs: [] });

    await home();

    expect(shown[1]!.state).toEqual({ screen: "rules" });
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toContain("discord-poker");
  });

  it("says when a key has no command", async () => {
    setUp();
    exits.push(call("z"), undefined);

    await home();

    expect(shown[1]!.notice).toBe("no command on z");
  });
});

describe("interrupt and busy", () => {
  it("runs the work with the same context and a title line outside a terminal", async () => {
    setUp();
    const { withBusy } = await import("@/app/runners/home/with-busy.ts");

    const result = await withBusy(t.ctx, "Working", async (busy) => busy === t.ctx);

    expect(result).toBe(true);
    expect(t.stderr()).toBe("Working…\n");
  });

  it("listens for the interrupt where the context says, and lets go", async () => {
    setUp();
    const { interruptSignal } = await import("@/shared/lib/interrupt-signal.ts");
    let fire: (() => void) | undefined;
    let isListening = false;
    const interrupt = interruptSignal({
      onInterrupt: (listener) => {
        fire = listener;
        isListening = true;
        return () => {
          isListening = false;
        };
      },
    });

    fire!();
    interrupt.release();

    expect(interrupt.signal.aborted).toBe(true);
    expect(isListening).toBe(false);
  });
});
