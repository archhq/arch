import { initialFlowsState } from "@/features/flows/model/flows-state.ts";
import { moduleListLines } from "@/features/graph/lib/module-list-rows.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { openBrowser } from "@/shared/lib/open-browser.ts";
import { openInEditor } from "@/shared/lib/open-editor.ts";
import { renderPage } from "@/features/html-view/lib/render-page.ts";
import type { ViewerState } from "@/views/viewer/viewer-view.tsx";
import { buildHtmlPage } from "./html-page.ts";
import { type ViewData, loadView } from "./load-view.ts";
import { diffRef, loadSpecDiff } from "./load-diff.ts";
import { LOCAL_HOST, serveHtml } from "./serve-html.ts";
import { loadGraph } from "@/app/runners/project/load-graph.ts";

export type ViewArgs = { flow?: string; html?: boolean; diff?: string; open?: boolean };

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

const waitForStop = (): Promise<void> =>
  new Promise((resolve) => {
    const stop = () => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      resolve();
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });

const runHtmlView = async (ctx: CliContext, args: ViewArgs): Promise<number> => {
  const ref = diffRef(args.diff);
  await buildHtmlPage(ctx.cwd, ref);
  const server = await serveHtml(async (nonce) =>
    renderPage(await buildHtmlPage(ctx.cwd, ref), nonce),
  );
  ctx.out(`arch view: ${server.url}\nServing on ${LOCAL_HOST} only; press Ctrl-C to stop.\n`);
  if (args.open !== false) openBrowser(server.url);
  await waitForStop();
  await server.close();
  return EXIT.ok;
};

const runDiffView = async (ctx: CliContext, args: ViewArgs): Promise<number> => {
  const ref = diffRef(args.diff);
  const { paths, spec } = await loadGraph(ctx.cwd);
  const views = await loadSpecDiff(paths.root, ref, spec);
  if (!ctx.interactive) {
    const lines = views.lines.length > 0 ? views.lines : [`arch/spec.js is the same as at ${ref}.`];
    ctx.out(`${lines.join("\n")}\n`);
    return EXIT.ok;
  }
  const { launchDiff } = await import("@/app/runners/view/launch-diff.tsx");
  await launchDiff(views, `arch view · arch/spec.js since ${ref}`);
  return EXIT.ok;
};

export const runViewCommand = async (ctx: CliContext, args: ViewArgs): Promise<number> => {
  if (args.html) return runHtmlView(ctx, args);
  if (args.diff !== undefined) return runDiffView(ctx, args);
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
