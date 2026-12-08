import {
  type ArchGraph,
  buildGraph,
  diffGraphs,
  diffStyles,
  graphSvg,
  layoutGraph,
  layoutSequence,
  sequenceSvg,
  unionGraph,
} from "@arch/graph";
import type { Evidence } from "@arch/schema";
import { diffSummary } from "@/features/html-view/lib/diff-summary.ts";
import type { PageDiff, PageModel } from "@/features/html-view/lib/page-model.ts";
import { loadGraph } from "@/app/runners/project/load-graph.ts";
import { specAtRef } from "./spec-at-ref.ts";

const describeEvidence = (evidence: Evidence): string => {
  if (evidence.kind === "edge") return `${evidence.file}:${evidence.line}  ${evidence.text.trim()}`;
  if (evidence.kind === "file") return evidence.file;
  return `arch/spec.js ${evidence.path}`;
};

const svgOf = (graph: ArchGraph, idPrefix: string) =>
  graphSvg(graph, layoutGraph(graph), {}, idPrefix);

const pageDiff = async (root: string, ref: string, after: ArchGraph): Promise<PageDiff> => {
  const before = await specAtRef(root, ref);
  if (!before.ok) return { kind: "unavailable", ref, reason: before.reason };
  const beforeGraph = buildGraph({ spec: before.spec });
  const diff = diffGraphs(beforeGraph, after);
  const union = unionGraph(beforeGraph, after);
  return {
    kind: "ready",
    ref,
    summary: diffSummary(diff),
    isEmpty: diff.isEmpty,
    together: graphSvg(union, layoutGraph(union), diffStyles(diff), "together"),
    before: svgOf(beforeGraph, "before"),
    after: svgOf(after, "after"),
  };
};

export const buildHtmlPage = async (cwd: string, ref: string): Promise<PageModel> => {
  const { paths, spec, graph, notice } = await loadGraph(cwd);
  const specOnly = buildGraph({ spec });
  return {
    title: `arch · ${graph.name}`,
    ...(notice ? { notice } : {}),
    graphSvg: svgOf(graph, "graph"),
    violations: graph.violations.map((violation) => ({
      rule: violation.rule,
      severity: violation.severity,
      message: violation.message,
      evidence: violation.evidence.map(describeEvidence),
    })),
    flows: Object.entries(graph.flowSteps).map(([name, steps]) => {
      const sequence = layoutSequence(steps);
      return {
        name,
        svg: sequenceSvg(sequence, `flow ${name}`),
        backed: sequence.backed,
        total: steps.length,
        missing: steps.filter((step) => step.evidence.kind === "missing").map((step) => step.text),
      };
    }),
    diff: await pageDiff(paths.root, ref, specOnly),
  };
};
