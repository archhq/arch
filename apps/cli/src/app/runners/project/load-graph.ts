import { readFileSync } from "node:fs";
import { checkFreshness, readFacts, readProjectSources } from "@arch/facts";
import { type ArchGraph, buildGraph } from "@arch/graph";
import { checkRules } from "@arch/rules";
import type { Spec } from "@arch/schema";
import { type ProjectPaths, findProjectRoot, projectPaths } from "@arch/spec";
import { viewNotice } from "@/features/graph/lib/view-notice.ts";
import { loadProjectConfig, loadProjectSpec } from "./load-project.ts";

export type LoadedGraph = {
  paths: ProjectPaths;
  spec: Spec;
  graph: ArchGraph;
  specSource: string;
  notice?: string;
};

export const loadGraph = async (cwd: string): Promise<LoadedGraph> => {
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
  const notice = viewNotice(facts, freshness);
  return {
    paths,
    spec,
    graph: buildGraph({ spec, ...(result ? { result } : {}) }),
    specSource: readFileSync(paths.specPath, "utf8"),
    ...(notice ? { notice } : {}),
  };
};
