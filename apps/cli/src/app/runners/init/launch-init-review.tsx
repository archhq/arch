import { buildGraph, layoutGraph, paintLayout } from "@arch/graph";
import type { RulesResult } from "@arch/rules";
import type { Spec } from "@arch/schema";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { InitGraphView } from "@/views/init/init-graph-view.tsx";

export const launchInitReview = async (
  spec: Spec,
  result: RulesResult,
  streams: TuiStreams = {},
): Promise<ReviewDecision> => {
  const graph = buildGraph({ spec, result });
  const layout = layoutGraph(graph);
  let decision: ReviewDecision = { kind: "discard" };
  const tui = openTui(
    <InitGraphView
      graph={graph}
      layout={layout}
      cells={paintLayout(layout, graph)}
      onDecide={(chosen) => {
        decision = chosen;
        tui.close();
      }}
    />,
    streams,
  );
  await tui.done;
  return decision;
};
