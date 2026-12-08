import { type Cell, type GraphLayout, layoutGraph, paintLayout } from "@arch/graph";
import { type LoadedGraph, loadGraph } from "@/app/runners/project/load-graph.ts";

export type ViewData = LoadedGraph & { layout: GraphLayout; cells: Cell[][] };

export const loadView = async (cwd: string): Promise<ViewData> => {
  const loaded = await loadGraph(cwd);
  const layout = layoutGraph(loaded.graph);
  return { ...loaded, layout, cells: paintLayout(layout, loaded.graph) };
};
