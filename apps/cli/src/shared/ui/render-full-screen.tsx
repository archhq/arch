import { type Instance, render } from "ink";
import { Fragment, type ReactNode, createContext } from "react";

export type TuiStreams = {
  stdout?: NodeJS.WriteStream;
  stdin?: NodeJS.ReadStream;
  isDebug?: boolean;
};

export type Tui = { done: Promise<void>; close(): void };

export const ScreenLiveContext = createContext(true);

const OPTIONS = { alternateScreen: true, exitOnCtrlC: false, patchConsole: false } as const;

type Mounted = { instance: Instance; exited: Promise<void> };

const mount = (node: ReactNode, streams: TuiStreams): Mounted => {
  const instance = render(node, {
    ...OPTIONS,
    ...(streams.stdout ? { stdout: streams.stdout } : {}),
    ...(streams.stdin ? { stdin: streams.stdin } : {}),
    ...(streams.isDebug ? { debug: true } : {}),
  });
  return { instance, exited: instance.waitUntilExit().then(() => undefined) };
};

type Held = { mounted: Mounted; streams: TuiStreams; node: ReactNode; shown: number };
let held: Held | undefined;

const framed = (node: ReactNode, key: number, isLive: boolean): ReactNode => (
  <ScreenLiveContext.Provider value={isLive}>
    <Fragment key={key}>{node}</Fragment>
  </ScreenLiveContext.Provider>
);

const openHeld = (host: Held, node: ReactNode): Tui => {
  const key = ++host.shown;
  host.node = node;
  host.mounted.instance.rerender(framed(node, key, true));
  let resolve: () => void = () => undefined;
  const done = new Promise<void>((settled) => {
    resolve = settled;
  });
  return {
    done,
    close: () => {
      if (host.shown === key && held === host) {
        host.mounted.instance.rerender(framed(node, key, false));
      }
      resolve();
    },
  };
};

const stop = async (mounted: Mounted): Promise<void> => {
  mounted.instance.unmount();
  await mounted.exited.catch(() => undefined);
};

/**
 * Keeps one full screen for a whole session. Every screen opened with openTui while it is held replaces the
 * one before in place, so the terminal never flashes back to the shell between steps. Closing a screen leaves
 * its last frame on display, switched off, until the next one takes over.
 */
export const holdScreen = (streams: TuiStreams = {}): { release(): Promise<void> } => {
  const host: Held = {
    mounted: mount(framed(null, 0, false), streams),
    streams,
    node: null,
    shown: 0,
  };
  held = host;
  return {
    release: async () => {
      if (held === host) held = undefined;
      await stop(host.mounted);
    },
  };
};

/** Gives the terminal back for something that writes to it directly, such as a prompt, and takes the screen again after. */
export const suspendScreen = async <T,>(work: () => Promise<T>): Promise<T> => {
  const host = held;
  if (!host) return work();
  await stop(host.mounted);
  try {
    return await work();
  } finally {
    if (held === host) {
      host.mounted = mount(framed(host.node, host.shown, false), host.streams);
    }
  }
};

export const openTui = (node: ReactNode, streams: TuiStreams = {}): Tui => {
  if (held) return openHeld(held, node);
  const { instance, exited } = mount(node, streams);
  return { done: exited, close: () => instance.unmount() };
};
