import type { ArchGraph } from "@arch/graph";
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import { useRulesKeys } from "@/features/rules/hooks/use-rules-keys.ts";
import { ruleRows } from "@/features/rules/lib/rule-rows.ts";
import { type RulesKeys, rulesFooter } from "@/features/rules/lib/rules-keymap.ts";
import {
  type RulesAction,
  type RulesState,
  initialRulesState,
  reduceRules,
} from "@/features/rules/model/rules-state.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { plural } from "@/shared/lib/format.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { panelLines, panelTargets } from "@/shared/lib/panel-row.ts";
import { theme } from "@/shared/lib/theme.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

type Props = {
  graph: ArchGraph;
  specSource: string;
  keys?: RulesKeys;
  initial?: RulesState;
  onOpen: (target: EditorTarget, state: RulesState) => void;
  onGraph: (state: RulesState) => void;
  onFlows?: (state: RulesState) => void;
  onQuit: () => void;
};

const CHROME_ROWS = 2;
const NO_FLOWS: RulesKeys = { hasFlows: false };

const emptyMessage = (graph: ArchGraph): string =>
  graph.hasFacts
    ? "No violations: the code follows every rule."
    : "No arch/facts.json yet: run arch scan to check the rules against the code.";

export const RulesView = ({
  graph,
  specSource,
  keys = NO_FLOWS,
  initial,
  onOpen,
  onGraph,
  onFlows,
  onQuit,
}: Props) => {
  const { width, height } = useScreen();
  const [state, setState] = useState<RulesState>(() => initial ?? initialRulesState());
  const rows = useMemo(() => ruleRows(graph.violations, specSource), [graph, specSource]);
  const targets = panelTargets(rows);
  const focused = targets[state.cursor];
  const errors = graph.violations.filter((violation) => violation.severity === "error").length;
  const warnings = graph.violations.length - errors;

  const effects: Partial<Record<RulesAction["type"], () => void>> = {
    open: () => focused?.target && onOpen(focused.target, state),
    graph: () => onGraph(state),
    flows: () => onFlows?.(state),
    quit: onQuit,
  };
  const act = (action: RulesAction) => {
    const effect = effects[action.type];
    if (effect) effect();
    else setState((current) => reduceRules(current, action, targets.length));
  };
  useRulesKeys(keys, act);

  const bodyHeight = Math.max(1, height - CHROME_ROWS);
  return (
    <Box flexDirection="column" width={width} height={height}>
      <Text bold wrap="truncate">
        {`arch view · rules · ${plural(errors, "error")} · ${plural(warnings, "warning")}`}
      </Text>
      <Box height={bodyHeight} flexDirection="column">
        {rows.length > 0 ? (
          <TextLines lines={panelLines(rows, bodyHeight, focused)} />
        ) : (
          <Text color={theme.muted}>{emptyMessage(graph)}</Text>
        )}
      </Box>
      <Footer text={rulesFooter(keys)} />
    </Box>
  );
};
