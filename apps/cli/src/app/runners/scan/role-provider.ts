import { ProfileError, resolveProvider } from "@arch/providers";
import type { ArchConfig, ProviderProfile, Role } from "@arch/schema";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { load } from "@/app/runners/providers/providers-file.ts";

export const roleProvider = (ctx: CliContext, role: Role, config: ArchConfig): ProviderProfile => {
  try {
    const preferred = config.roles[role];
    const resolved = resolveProvider(load(ctx), { role, ...(preferred ? { preferred } : {}) });
    for (const warning of resolved.warnings) ctx.err(`arch: ${warning}\n`);
    return resolved.profile;
  } catch (error) {
    if (!(error instanceof ProfileError)) throw error;
    throw new CliError(error.message, {
      hint: `The ${role} role needs an agent. Add one with \`arch providers add\`.`,
    });
  }
};
