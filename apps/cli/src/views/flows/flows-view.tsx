import { type ArchGraph, layoutSequence } from "@arch/graph";
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import { useFlowsKeys } from "@/features/flows/hooks/use-flows-keys.ts";
import { type FlowsKeys, flowsFooter } from "@/features/flows/lib/flows-keymap.ts";
import { sequenceLines } from "@/features/flows/lib/sequence-lines.ts";
import { stepPanelRows } from "@/features/flows/lib/step-panel-rows.ts";
import {
  type FlowsAction,
  type FlowsContext,
  type FlowsState,
  initialFlowsState,
  reduceFlows,
} from "@/features/flows/model/flows-state.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { panelLines, panelTargets } from "@/shared/lib/panel-row.ts";
import { theme } from "@/shared/lib/theme.ts";
import { windowAround } from "@/shared/lib/window-around.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

type Props = {
  graph: ArchGraph;
  keys?: FlowsKeys;
  initial?: FlowsState;
  onOpen: (target: EditorTarget, state: FlowsState) => void;
  onGraph: (state: FlowsState) => void;
  onRules?: (state: FlowsState) => void;
  onQuit: () => void;
};

const CHROME_ROWS = 3;
const PANEL_ROWS = 6;
const NO_RULES: FlowsKeys = { hasRules: false };

export const FlowsView = ({
  graph,
  keys = NO_RULES,
  initial,
  onOpen,
  onGraph,
  onRules,
  onQuit,
}: Props) => {
  const { width, height } = useScreen();
  const names = Object.keys(graph.flowSteps);
  const [state, setState] = useState<FlowsState>(() => initial ?? initialFlowsState());
  const name = names[state.flow];
  const steps = useMemo(() => (name ? graph.flowSteps[name]! : []), [graph, name]);
  const sequence = useMemo(() => layoutSequence(steps), [steps]);
  const rows = stepPanelRows(graph, steps[state.step]);
  const targets = panelTargets(rows);
  const focused = state.mode === "evidence" ? targets[state.cursor] : undefined;
  const panelHeight = Math.min(rows.length, PANEL_ROWS);
  const bodyHeight = Math.max(1, height - CHROME_ROWS - panelHeight);
  const context: FlowsContext = {
    flows: names.length,
    steps: (flow) => graph.flowSteps[names[flow]!]?.length ?? 0,
    targets: targets.length,
  };

  const effects: Partial<Record<FlowsAction["type"], () => void>> = {
    open: () => focused?.target && onOpen(focused.target, state),
    graph: () => onGraph(state),
    rules: () => onRules?.(state),
    quit: onQuit,
  };
  const act = (action: FlowsAction) => {
    const effect = effects[action.type];
    if (effect) effect();
    else setState((current) => reduceFlows(current, action, context));
  };
  useFlowsKeys(state.mode, keys, act);

  const lines = sequenceLines(sequence, state.step);
  const selectedRow = lines.findIndex((line) => line.key === `arrow-${state.step}`);
  const title = name
    ? `arch view · flows · ${name} (${state.flow + 1}/${names.length}) · ${sequence.backed}/${steps.length} steps backed`
    : "arch view · flows";

  return (
    <Box flexDirection="column" width={width} height={height}>
      <Text bold wrap="truncate">
        {title}
      </Text>
      <Box height={bodyHeight} flexDirection="column">
        {name ? (
          <TextLines lines={windowAround(lines, selectedRow, bodyHeight)} />
        ) : (
          <Text color={theme.muted}>No flows in arch/spec.js yet.</Text>
        )}
      </Box>
      <Text color={theme.muted} wrap="truncate">
        {"─".repeat(width)}
      </Text>
      <Box height={panelHeight} flexDirection="column">
        <TextLines lines={panelLines(rows, panelHeight, focused)} />
      </Box>
      <Footer text={flowsFooter(state.mode, keys)} />
    </Box>
  );
};
