import type { CliContext } from "./cli-context.ts";

export type Interrupt = { signal: AbortSignal; abort(): void; release(): void };

const onSigint = (listener: () => void): (() => void) => {
  process.once("SIGINT", listener);
  return () => process.off("SIGINT", listener);
};

export const interruptSignal = (ctx: Pick<CliContext, "onInterrupt">): Interrupt => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  return {
    signal: controller.signal,
    abort,
    release: (ctx.onInterrupt ?? onSigint)(abort),
  };
};
