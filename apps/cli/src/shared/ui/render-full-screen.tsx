import { type Instance, render } from "ink";
import type { ReactNode } from "react";

export type TuiStreams = {
  stdout?: NodeJS.WriteStream;
  stdin?: NodeJS.ReadStream;
};

export type Tui = { done: Promise<void>; close(): void };

export const openTui = (node: ReactNode, streams: TuiStreams = {}): Tui => {
  const instance: Instance = render(node, {
    alternateScreen: true,
    exitOnCtrlC: false,
    patchConsole: false,
    ...(streams.stdout ? { stdout: streams.stdout } : {}),
    ...(streams.stdin ? { stdin: streams.stdin } : {}),
  });
  return {
    done: instance.waitUntilExit().then(() => undefined),
    close: () => instance.unmount(),
  };
};
