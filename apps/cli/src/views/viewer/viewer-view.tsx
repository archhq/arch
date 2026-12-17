import type { ArchGraph, Cell, GraphLayout } from "@arch/graph";
import { useState } from "react";
import type { FlowsState } from "@/features/flows/model/flows-state.ts";
import type { GraphState } from "@/features/graph/model/graph-state.ts";
import type { RulesState } from "@/features/rules/model/rules-state.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { FlowsView } from "@/views/flows/flows-view.tsx";
import type { GraphCommand } from "@/features/graph/lib/graph-keymap.ts";
import { type CommandCall, GraphView } from "@/views/graph/graph-view.tsx";
import { RulesView } from "@/views/rules/rules-view.tsx";

export type ViewerScreen = "graph" | "flows" | "rules";
export type ViewerState = {
  screen: ViewerScreen;
  graph?: GraphState;
  flows?: FlowsState;
  rules?: RulesState;
};

type Props = {
  graph: ArchGraph;
  layout: GraphLayout;
  cells: Cell[][];
  specSource: string;
  title?: string;
  notice?: string;
  commands?: readonly GraphCommand[];
  onCommand?: (command: CommandCall, state: ViewerState) => void;
  initial: ViewerState;
  onOpen: (target: EditorTarget, state: ViewerState) => void;
  onQuit: () => void;
};

export const ViewerView = ({
  graph,
  layout,
  cells,
  specSource,
  title,
  notice,
  commands,
  onCommand,
  initial,
  onOpen,
  onQuit,
}: Props) => {
  const [state, setState] = useState<ViewerState>(initial);
  const hasFlows = Object.keys(graph.flowSteps).length > 0;
  const show = (screen: ViewerScreen, saved: Partial<ViewerState>) =>
    setState({ ...state, ...saved, screen });

  if (state.screen === "rules") {
    return (
      <RulesView
        graph={graph}
        specSource={specSource}
        keys={{ hasFlows }}
        {...(state.rules ? { initial: state.rules } : {})}
        onOpen={(target, rules) => onOpen(target, { ...state, rules })}
        onGraph={(rules) => show("graph", { rules })}
        onFlows={(rules) => show("flows", { rules })}
        onQuit={onQuit}
      />
    );
  }
  if (state.screen === "flows") {
    return (
      <FlowsView
        graph={graph}
        keys={{ hasRules: true }}
        {...(state.flows ? { initial: state.flows } : {})}
        onOpen={(target, flows) => onOpen(target, { ...state, flows })}
        onGraph={(flows) => show("graph", { flows })}
        onRules={(flows) => show("rules", { flows })}
        onQuit={onQuit}
      />
    );
  }
  return (
    <GraphView
      graph={graph}
      layout={layout}
      cells={cells}
      keys={{ hasFlows, hasRules: true, ...(commands ? { commands } : {}) }}
      {...(title ? { title } : {})}
      {...(notice ? { notice } : {})}
      {...(state.graph ? { initial: state.graph } : {})}
      onOpen={(target, current) => onOpen(target, { ...state, graph: current })}
      onCommand={(command, current) => onCommand?.(command, { ...state, graph: current })}
      onScreen={(screen, current) => show(screen, { graph: current })}
      onQuit={onQuit}
    />
  );
};
