import { loadProviders } from "@arch/store";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { EXIT } from "@/shared/lib/errors.ts";
import { addProvider } from "@/app/runners/providers/add-provider.ts";
import { removeProviderCmd } from "@/app/runners/providers/remove-provider.ts";
import { setDefaultCmd } from "@/app/runners/providers/set-default-provider.ts";

type Choice = "add" | "default" | "remove" | "back";

export const manageProviders = async (ctx: CliContext): Promise<number> => {
  const names = (loadProviders(ctx.paths)?.providers ?? []).map((provider) => provider.name);
  const choice = await ctx.prompter.select<Choice>({
    message: "Providers",
    options: [
      { value: "add", label: "Add a provider" },
      ...(names.length > 1 ? [{ value: "default" as const, label: "Choose the default" }] : []),
      ...(names.length > 0 ? [{ value: "remove" as const, label: "Remove one" }] : []),
      { value: "back", label: "Back" },
    ],
  });
  if (choice === "back") return EXIT.ok;
  if (choice === "add") return addProvider(ctx, {});
  const name = await ctx.prompter.select({
    message: choice === "default" ? "Default provider" : "Remove which provider?",
    options: names.map((value) => ({ value, label: value })),
  });
  return choice === "default" ? setDefaultCmd(ctx, name) : removeProviderCmd(ctx, name, {});
};
