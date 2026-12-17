import { git } from "@arch/migrate";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { plural } from "@/shared/lib/format.ts";

const OUTSIDE_ARCH = ["--", ".", ":(exclude)arch", ":(exclude).arch"] as const;

export const confirmStart = async (ctx: CliContext, root: string): Promise<boolean> => {
  const status = git(root, ["status", "--porcelain", ...OUTSIDE_ARCH], ctx.env);
  const changed = status.ok ? status.stdout.split("\n").filter((line) => line !== "").length : 0;
  if (changed === 0) return true;
  return ctx.prompter.confirm({
    message: `${plural(changed, "file")} changed since the last commit. The migration branch starts from the last commit and will not include them. Continue?`,
    initialValue: false,
  });
};
