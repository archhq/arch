import { initialFlowsState } from "@/features/flows/model/flows-state.ts";
import { moduleListLines } from "@/features/graph/lib/module-list-rows.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { openInEditor } from "@/shared/lib/open-editor.ts";
import type { ViewerState } from "@/views/viewer/viewer-view.tsx";
import { type ViewData, loadView } from "./load-view.ts";

export type ViewArgs = { flow?: string };

const initialState = (data: ViewData, flow: string | undefined): ViewerState => {
  if (flow === undefined) return { screen: "graph" };
  const names = Object.keys(data.graph.flowSteps);
  const index = names.indexOf(flow);
  if (index === -1) {
    throw new CliError(`arch: no flow named "${flow}"`, {
      exitCode: EXIT.usage,
      hint: names.length > 0 ? `Flows: ${names.join(", ")}.` : "arch/spec.js declares no flows.",
    });
  }
  return { screen: "flows", flows: initialFlowsState(index) };
};

export const runViewCommand = async (ctx: CliContext, args: ViewArgs): Promise<number> => {
  const data = await loadView(ctx.cwd);
  const initial = initialState(data, args.flow);
  if (!ctx.interactive) {
    const lines = moduleListLines(data.graph, "").map((line) =>
      line.runs.map((run) => run.text).join(""),
    );
    ctx.out(`${[...(data.notice ? [data.notice] : []), ...lines].join("\n")}\n`);
    return EXIT.ok;
  }
  const { launchViewer } = await import("@/app/runners/view/launch-viewer.tsx");
  await launchViewer(data, initial, (target) => openInEditor(ctx.env, data.paths.root, target));
  return EXIT.ok;
};
