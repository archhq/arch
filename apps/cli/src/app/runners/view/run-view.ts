import { moduleListLines } from "@/features/graph/lib/module-list-rows.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { EXIT } from "@/shared/lib/errors.ts";
import { openInEditor } from "@/shared/lib/open-editor.ts";
import { loadView } from "./load-view.ts";

export type ViewArgs = { flow?: string };

export const runViewCommand = async (ctx: CliContext, _args: ViewArgs): Promise<number> => {
  const data = await loadView(ctx.cwd);
  if (!ctx.interactive) {
    const lines = moduleListLines(data.graph, "").map((line) =>
      line.runs.map((run) => run.text).join(""),
    );
    ctx.out(`${[...(data.notice ? [data.notice] : []), ...lines].join("\n")}\n`);
    return EXIT.ok;
  }
  const { launchViewer } = await import("@/app/runners/view/launch-viewer.tsx");
  await launchViewer(data, (target) => openInEditor(ctx.env, data.paths.root, target));
  return EXIT.ok;
};
