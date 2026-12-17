import type { ArchGraph, Cell, GraphLayout } from "@arch/graph";
import { INIT_COMMANDS } from "@/features/init/lib/init-commands.ts";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { GraphView } from "@/views/graph/graph-view.tsx";

type Props = {
  graph: ArchGraph;
  layout: GraphLayout;
  cells: Cell[][];
  onDecide: (decision: ReviewDecision) => void;
};

const decisionOf = (key: string, text: string): ReviewDecision =>
  key === "a" ? { kind: "write" } : { kind: "refine", feedback: text };

export const InitGraphView = ({ graph, layout, cells, onDecide }: Props) => (
  <GraphView
    graph={graph}
    layout={layout}
    cells={cells}
    title="arch init · the drafted architecture"
    keys={{ hasFlows: false, hasRules: false, commands: INIT_COMMANDS, quitLabel: "discard" }}
    onCommand={(call) => onDecide(decisionOf(call.key, call.text))}
    onOpen={() => {}}
    onQuit={() => onDecide({ kind: "discard" })}
  />
);
