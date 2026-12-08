import { readFileSync } from "node:fs";
import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import {
  type ArchGraph,
  type Cell,
  type GraphLayout,
  buildGraph,
  layoutGraph,
  paintLayout,
} from "@arch/graph";
import { checkRules } from "@arch/rules";
import { type ProjectPaths, findProjectRoot, projectPaths } from "@arch/spec";
import { viewNotice } from "@/features/graph/lib/view-notice.ts";
import { loadProjectConfig, loadProjectSpec } from "@/app/runners/project/load-project.ts";

export type ViewData = {
  paths: ProjectPaths;
  graph: ArchGraph;
  layout: GraphLayout;
  cells: Cell[][];
  specSource: string;
  notice?: string;
};

export const loadView = async (cwd: string): Promise<ViewData> => {
  const paths = projectPaths(findProjectRoot(cwd));
  const config = await loadProjectConfig(paths);
  const spec = await loadProjectSpec(paths);
  const facts = readFacts(paths.factsPath);
  const freshness =
    facts.kind === "ok"
      ? checkFreshness(facts.facts, readProjectSources(paths.root, config).files)
      : undefined;
  const result =
    facts.kind === "ok"
      ? checkRules({ spec, facts: facts.facts, unmapped: config.unmapped })
      : undefined;
  const graph = buildGraph({ spec, ...(result ? { result } : {}) });
  const layout = layoutGraph(graph);
  const notice = viewNotice(facts, freshness);
  return {
    paths,
    graph,
    layout,
    cells: paintLayout(layout, graph),
    specSource: readFileSync(paths.specPath, "utf8"),
    ...(notice ? { notice } : {}),
  };
};
