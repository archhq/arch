import { type DiffViews, paintLayout } from "@arch/graph";
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import { useDiffKeys } from "@/features/diff/hooks/use-diff-keys.ts";
import { diffFooter } from "@/features/diff/lib/diff-keymap.ts";
import { type DiffAction, initialDiffState, reduceDiff } from "@/features/diff/model/diff-state.ts";
import { cellLines } from "@/features/graph/lib/cell-lines.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { theme } from "@/shared/lib/theme.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

type Props = { views: DiffViews; title: string; canQuitBack?: boolean; onQuit: () => void };

const CHROME_ROWS = 3;
const MAX_CHANGE_ROWS = 8;

export const DiffView = ({ views, title, canQuitBack = false, onQuit }: Props) => {
  const { width, height } = useScreen();
  const [state, setState] = useState(initialDiffState);
  const side = views[state.mode];
  const cells = useMemo(() => paintLayout(side.layout, side.graph, side.styles), [side]);

  const shownChanges =
    views.lines.length > MAX_CHANGE_ROWS ? MAX_CHANGE_ROWS - 1 : views.lines.length;
  const hidden = views.lines.length - shownChanges;
  const changeRows = Math.max(
    1,
    views.lines.length === 0 ? 1 : shownChanges + (hidden > 0 ? 1 : 0),
  );
  const gridHeight = Math.max(1, height - CHROME_ROWS - changeRows);
  const bounds = { maxX: side.layout.width - width, maxY: side.layout.height - gridHeight };

  useDiffKeys((action: DiffAction) => {
    if (action.type === "quit") return onQuit();
    setState((current) => reduceDiff(current, action, bounds));
  });

  return (
    <Box flexDirection="column">
      <Text bold wrap="truncate">{`${title} · ${state.mode}`}</Text>
      {views.lines.length === 0 && (
        <Text color={theme.muted}>No changes to modules, dependencies or flows.</Text>
      )}
      {views.lines.slice(0, shownChanges).map((line) => (
        <Text key={line} wrap="truncate" color={theme.accent}>
          {line}
        </Text>
      ))}
      {hidden > 0 && <Text color={theme.muted}>{`… ${hidden} more`}</Text>}
      <Text color={theme.muted} wrap="truncate">
        {"─".repeat(Math.max(1, width))}
      </Text>
      <TextLines lines={cellLines(cells, { x: state.x, y: state.y, width, height: gridHeight })} />
      <Footer text={diffFooter(canQuitBack)} />
    </Box>
  );
};
