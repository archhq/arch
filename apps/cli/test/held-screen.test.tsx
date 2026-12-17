import { stripVTControlCharacters } from "node:util";
import { Text } from "ink";
import { describe, expect, it } from "vitest";
import { useInput } from "@/shared/hooks/use-input.ts";
import { holdScreen, openTui, suspendScreen } from "@/shared/ui/render-full-screen.tsx";
import { SizedStdout, TestStdin } from "./render-at.tsx";
import { until } from "./until.ts";

const Probe = ({ name, keys }: { name: string; keys: string[] }) => {
  useInput((input) => keys.push(`${name}:${input}`));
  return <Text>{`screen ${name}`}</Text>;
};

const terminal = () => {
  const stdout = new SizedStdout(40, 6);
  const stdin = new TestStdin();
  return {
    stdin,
    streams: {
      isDebug: true,
      stdout: stdout as unknown as NodeJS.WriteStream,
      stdin: stdin as unknown as NodeJS.ReadStream,
    },
    frame: () =>
      stdout.frames
        .map((frame) => stripVTControlCharacters(frame))
        .findLast((text) => text.includes("screen")) ?? "",
  };
};

describe("a held screen", () => {
  it("swaps screens in place, keeps the last frame after a close and ignores keys until the next screen", async () => {
    const term = terminal();
    const keys: string[] = [];
    const screen = holdScreen(term.streams);

    const first = openTui(<Probe name="one" keys={keys} />);
    await until(term.frame, "screen one");
    term.stdin.write("a");
    first.close();
    await first.done;
    term.stdin.write("b");

    expect(term.frame()).toContain("screen one");
    expect(keys).toEqual(["one:a"]);

    const second = openTui(<Probe name="two" keys={keys} />);
    await until(term.frame, "screen two");
    term.stdin.write("c");
    second.close();
    await screen.release();

    expect(keys).toEqual(["one:a", "two:c"]);
  });

  it("gives the terminal back for a question and takes the screen again after", async () => {
    const term = terminal();
    const screen = holdScreen(term.streams);
    const tui = openTui(<Probe name="one" keys={[]} />);
    await until(term.frame, "screen one");

    const answer = await suspendScreen(async () => "typed");
    await until(term.frame, "screen one");

    expect(answer).toBe("typed");
    tui.close();
    await screen.release();
  });

  it("runs the work as it is when nothing is held", async () => {
    expect(await suspendScreen(async () => 3)).toBe(3);
  });
});
