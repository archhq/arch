import {
  type ArchGraph,
  type Cell,
  type GraphLayout,
  focusGraph,
  layoutGraph,
  paintLayout,
} from "@arch/graph";
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import { useGraphKeys } from "@/features/graph/hooks/use-graph-keys.ts";
import { cellLines } from "@/features/graph/lib/cell-lines.ts";
import { layerGroups } from "@/features/graph/lib/layer-groups.ts";
import { layerPanelRows } from "@/features/graph/lib/layer-panel-rows.ts";
import { defaultSelection } from "@/features/graph/lib/default-selection.ts";
import { type GraphKeys, graphFooter, graphHelp } from "@/features/graph/lib/graph-keymap.ts";
import { listOrder, moduleListLines } from "@/features/graph/lib/module-list-rows.ts";
import { modulePanelRows } from "@/features/graph/lib/module-panel-rows.ts";
import { followViewport } from "@/features/graph/lib/viewport.ts";
import {
  type GraphAction,
  type GraphScope,
  type GraphState,
  initialGraphState,
} from "@/features/graph/model/graph-state.ts";
import { type GraphContext, reduceGraph } from "@/features/graph/model/reduce-graph.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { plural } from "@/shared/lib/format.ts";
import type { GraphNode } from "@arch/graph";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { panelLines, panelTargets } from "@/shared/lib/panel-row.ts";
import { plainLine } from "@/shared/lib/text-runs.ts";
import { theme } from "@/shared/lib/theme.ts";
import { windowAround } from "@/shared/lib/window-around.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

export type GraphScreen = "flows" | "rules";
export type CommandCall = { key: string; text: string };

type Props = {
  graph: ArchGraph;
  layout: GraphLayout;
  cells: Cell[][];
  title?: string;
  notice?: string;
  keys?: GraphKeys;
  initial?: GraphState;
  onOpen: (target: EditorTarget, state: GraphState) => void;
  onScreen?: (screen: GraphScreen, state: GraphState) => void;
  onCommand?: (command: CommandCall, state: GraphState) => void;
  onQuit: () => void;
};

export const NARROW_WIDTH = 80;
const CHROME_ROWS = 3;
const MIN_PANEL_ROWS = 5;
const PANEL_SHARE = 0.3;
const NO_SCREENS: GraphKeys = { hasFlows: false, hasRules: false };

const summaryOf = (
  title: string,
  graph: ArchGraph,
  scope: GraphScope,
  selected: string,
  layer: string,
): string => {
  const crumbs =
    scope === "map" ? "" : scope === "layer" ? ` › ${layer}` : ` › ${layer} › ${selected}`;
  const errors = graph.violations.filter((violation) => violation.severity === "error").length;
  const warnings = graph.violations.length - errors;
  const checked = graph.hasFacts
    ? ` · ${plural(errors, "error")} · ${plural(warnings, "warning")}`
    : "";
  return `${title} · ${graph.name}${crumbs} · ${graph.nodes.length} modules${checked}`;
};

const CONTEXT_STYLE = {
  box: (node: GraphNode) => (node.isContext ? ("kept" as const) : ("box" as const)),
};

export const GraphView = ({
  graph,
  layout,
  cells,
  title = "arch view",
  notice,
  keys = NO_SCREENS,
  initial,
  onOpen,
  onScreen,
  onCommand,
  onQuit,
}: Props) => {
  const { width, height } = useScreen();
  const [state, setState] = useState<GraphState>(
    () => initial ?? initialGraphState(defaultSelection(graph, layout)),
  );
  const isNarrow = width < NARROW_WIDTH;
  const rows = useMemo(() => modulePanelRows(graph, state.selected), [graph, state.selected]);
  const groups = useMemo(() => layerGroups(graph), [graph]);
  const selectedLayer = graph.nodes.find((node) => node.name === state.selected)?.layer ?? "";
  const scope: GraphScope = isNarrow ? "map" : (state.scope ?? "map");
  const scoped = useMemo(() => {
    if (scope === "map") return undefined;
    const focused = focusGraph(
      graph,
      scope === "layer" ? { layer: selectedLayer } : { module: state.selected },
    );
    const focusedLayout = layoutGraph(focused);
    return {
      graph: focused,
      layout: focusedLayout,
      cells: paintLayout(focusedLayout, focused, CONTEXT_STYLE),
    };
  }, [graph, scope, selectedLayer, scope === "module" ? state.selected : ""]);
  const active = scoped ?? { graph, layout, cells };
  const targets = panelTargets(rows);
  const order = useMemo(() => listOrder(graph), [graph]);
  const panelRows =
    scope === "layer" && state.mode !== "evidence" ? layerPanelRows(graph, selectedLayer) : rows;
  const panelHeight = Math.min(
    panelRows.length,
    Math.max(MIN_PANEL_ROWS, Math.floor((height - CHROME_ROWS) * PANEL_SHARE)),
  );
  const prompt =
    state.mode === "command"
      ? keys.commands?.find((command) => command.key === state.command)?.asks
      : undefined;
  const mapHeight = Math.max(
    1,
    height - CHROME_ROWS - panelHeight - (notice ? 1 : 0) - (prompt ? 1 : 0),
  );
  const total = { width: active.layout.width, height: active.layout.height };
  const view = { width, height: mapHeight };
  const context: GraphContext = {
    boxes: active.layout.boxes,
    order,
    groups: groups.map((group) => group.nodes),
    isNarrow,
    targets: targets.length,
    view,
    total,
  };
  const focused = state.mode === "evidence" ? targets[state.cursor] : undefined;

  const effects: Partial<Record<GraphAction["type"], () => void>> = {
    open: () => focused?.target && onOpen(focused.target, state),
    quit: onQuit,
    ascend: () => {
      if (scope !== "map") setState((current) => reduceGraph(current, { type: "ascend" }, context));
      else if (!keys.commands) onQuit();
    },
    flows: () => onScreen?.("flows", state),
    rules: () => onScreen?.("rules", state),
    send: () => {
      const text = state.query.trim();
      if (state.command && text !== "")
        onCommand?.({ key: state.command, text }, { ...state, mode: "map", query: "" });
    },
  };
  const act = (action: GraphAction) => {
    if (action.type === "command") return onCommand?.({ key: action.key, text: "" }, state);
    const effect = effects[action.type];
    if (effect) effect();
    else setState((current) => reduceGraph(current, action, context));
  };
  useGraphKeys(state.mode, keys, act);

  const offset = followViewport(
    state.offset,
    active.layout.boxes.find((box) => box.name === state.selected),
    view,
    total,
  );
  const listLines = useMemo(() => moduleListLines(graph, state.selected), [graph, state.selected]);
  const mapLines =
    state.mode === "help"
      ? graphHelp(keys).map((line, index) => plainLine(`help-${index}`, line))
      : isNarrow
        ? windowAround(
            listLines,
            listLines.findIndex((line) => line.key === `module-${state.selected}`),
            mapHeight,
          )
        : cellLines(active.cells, { ...offset, ...view }, state.selected);
  const footer =
    state.mode === "search"
      ? `/${state.query}▏ · ${graphFooter("search", keys, scope)}`
      : graphFooter(state.mode, keys, scope);

  return (
    <Box flexDirection="column" width={width} height={height}>
      <Text bold wrap="truncate">
        {summaryOf(title, active.graph, scope, state.selected, selectedLayer)}
      </Text>
      {notice && (
        <Text color={theme.warning} wrap="truncate">
          {notice}
        </Text>
      )}
      <Box height={mapHeight} flexDirection="column">
        <TextLines lines={mapLines} />
      </Box>
      <Text color={theme.muted} wrap="truncate">
        {"─".repeat(width)}
      </Text>
      <Box height={panelHeight} flexDirection="column">
        <TextLines lines={panelLines(panelRows, panelHeight, focused)} />
      </Box>
      {prompt && (
        <Text wrap="truncate-start" color={theme.selected}>
          {`${prompt}: ${state.query}▏`}
        </Text>
      )}
      <Footer text={footer} />
    </Box>
  );
};
