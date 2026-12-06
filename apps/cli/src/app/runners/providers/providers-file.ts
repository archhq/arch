import { emptyProvidersFile } from "@arch/providers";
import { type ProvidersFile } from "@arch/schema";
import { loadProviders } from "@arch/store";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";

export function load(ctx: CliContext): ProvidersFile {
  return loadProviders(ctx.paths) ?? emptyProvidersFile();
}

export const need = (file: ProvidersFile, name: string) => {
  const p = file.providers.find((provider) => provider.name === name);
  if (!p)
    throw new CliError(`arch: no provider named "${name}"`, {
      hint: `Have: ${file.providers.map((provider) => provider.name).join(", ") || "none"}. Add one with \`arch providers add\`.`,
    });
  return p;
};
