import { loadProviders } from "@arch/store";
import { firstRun } from "@/features/provider-setup/lib/first-run.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";

export const ensureProviders = async (ctx: CliContext): Promise<void> => {
  const file = loadProviders(ctx.paths);
  if (file?.providers.some((provider) => provider.enabled)) return;
  await firstRun(ctx, "arch");
};
