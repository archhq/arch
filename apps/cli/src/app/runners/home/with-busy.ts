import type { CliContext } from "@/shared/lib/cli-context.ts";

export const withBusy = async <T>(
  ctx: CliContext,
  title: string,
  work: (busy: CliContext) => Promise<T>,
): Promise<T> => {
  if (!ctx.interactive) {
    ctx.err(`${title}…\n`);
    return work(ctx);
  }
  const { launchBusy } = await import("@/app/runners/home/launch-busy.tsx");
  const listeners = new Set<() => void>();
  const screen = launchBusy(title, ctx.now, () => {
    for (const listener of listeners) listener();
  });
  try {
    return await work({
      ...ctx,
      onActivity: screen.onActivity,
      onInterrupt: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    });
  } finally {
    await screen.close();
  }
};
