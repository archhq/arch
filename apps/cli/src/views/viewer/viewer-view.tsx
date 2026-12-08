import type { ArchGraph, Cell, GraphLayout } from "@arch/graph";
import { useState } from "react";
import type { FlowsState } from "@/features/flows/model/flows-state.ts";
import type { GraphState } from "@/features/graph/model/graph-state.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { FlowsView } from "@/views/flows/flows-view.tsx";
import { GraphView } from "@/views/graph/graph-view.tsx";

export type ViewerScreen = "graph" | "flows";
export type ViewerState = { screen: ViewerScreen; graph?: GraphState; flows?: FlowsState };

type Props = {
  graph: ArchGraph;
  layout: GraphLayout;
  cells: Cell[][];
  notice?: string;
  initial: ViewerState;
  onOpen: (target: EditorTarget, state: ViewerState) => void;
  onQuit: () => void;
};

export const ViewerView = ({ graph, layout, cells, notice, initial, onOpen, onQuit }: Props) => {
  const [state, setState] = useState<ViewerState>(initial);
  const hasFlows = Object.keys(graph.flowSteps).length > 0;
  if (state.screen === "flows") {
    return (
      <FlowsView
        graph={graph}
        {...(state.flows ? { initial: state.flows } : {})}
        onOpen={(target, flows) => onOpen(target, { ...state, flows })}
        onGraph={(flows) => setState({ ...state, screen: "graph", flows })}
        onQuit={onQuit}
      />
    );
  }
  return (
    <GraphView
      graph={graph}
      layout={layout}
      cells={cells}
      keys={{ hasFlows, hasRules: false }}
      {...(notice ? { notice } : {})}
      {...(state.graph ? { initial: state.graph } : {})}
      onOpen={(target, current) => onOpen(target, { ...state, graph: current })}
      onScreen={(screen, current) => {
        if (screen === "flows") setState({ ...state, screen, graph: current });
      }}
      onQuit={onQuit}
    />
  );
};
