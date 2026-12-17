import { type CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { PromptCancelled } from "@/shared/lib/prompter.ts";
import { failureNotice, outputNotice } from "@/features/home/lib/command-notice.ts";
import { runEditCommand } from "@/app/runners/edit/run-edit.ts";
import { fixViolations } from "./fix-violations.ts";
import { manageProviders } from "./manage-providers.ts";
import { updateIndex } from "./update-index.ts";

type Handler = (ctx: CliContext, text: string) => Promise<string | undefined>;

const printed =
  (run: (ctx: CliContext) => Promise<number>): Handler =>
  async (ctx) => {
    let output = "";
    await run({ ...ctx, out: (text) => void (output += text), err: () => {} });
    return outputNotice(output);
  };

const HANDLERS: Record<string, Handler> = {
  e: (ctx, text) => printed((captured) => runEditCommand(captured, { prompt: text }))(ctx, text),
  m: printed(fixViolations),
  u: (ctx) => updateIndex(ctx),
  p: printed(manageProviders),
};

export const hasHomeCommand = (key: string): boolean => Object.hasOwn(HANDLERS, key);

export const runHomeCommand = async (
  ctx: CliContext,
  key: string,
  text: string,
): Promise<string | undefined> => {
  try {
    return await HANDLERS[key]!(ctx, text);
  } catch (error) {
    if (error instanceof PromptCancelled) return "Cancelled";
    if (error instanceof CliError) return failureNotice(error);
    return failureNotice({ message: (error as Error).message });
  }
};
