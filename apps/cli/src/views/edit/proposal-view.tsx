import { type DiffViews, paintLayout } from "@arch/graph";
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import { useProposalKeys } from "@/features/edit/hooks/use-proposal-keys.ts";
import {
  PROPOSAL_FEEDBACK_FOOTER,
  PROPOSAL_FOOTER,
  type ProposalMode,
} from "@/features/edit/lib/proposal-keymap.ts";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { type DiffState, reduceDiff } from "@/features/diff/model/diff-state.ts";
import { cellLines } from "@/features/graph/lib/cell-lines.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { theme } from "@/shared/lib/theme.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

type Props = {
  views: DiffViews;
  request: string;
  rationale: string;
  impact: string;
  onDecide: (decision: EditDecision) => void;
};

const MAX_CHANGE_ROWS = 6;
const CHROME_ROWS = 4;

export const PROPOSAL_START: DiffState = { mode: "after", x: 0, y: 0 };

export const ProposalView = ({ views, request, rationale, impact, onDecide }: Props) => {
  const { width, height } = useScreen();
  const [view, setView] = useState(PROPOSAL_START);
  const [mode, setMode] = useState<ProposalMode>("review");
  const [feedback, setFeedback] = useState("");
  const side = views[view.mode];
  const cells = useMemo(() => paintLayout(side.layout, side.graph, side.styles), [side]);
  const shown = views.lines.slice(0, MAX_CHANGE_ROWS);
  const hidden = views.lines.length - shown.length;
  const gridHeight = Math.max(
    1,
    height -
      CHROME_ROWS -
      Math.max(1, shown.length + (hidden > 0 ? 1 : 0)) -
      (mode === "feedback" ? 1 : 0),
  );
  const bounds = { maxX: side.layout.width - width, maxY: side.layout.height - gridHeight };

  useProposalKeys(mode, (action) => {
    if (action.type === "approve") return onDecide({ kind: "approve" });
    if (action.type === "discard") return onDecide({ kind: "discard" });
    if (action.type === "refine") return setMode("feedback");
    if (action.type === "back") return setMode("review");
    if (action.type === "view")
      return setView((current) => reduceDiff(current, action.action, bounds));
    if (action.type === "type") return setFeedback((current) => current + action.text);
    if (action.type === "erase") return setFeedback((current) => current.slice(0, -1));
    if (action.type === "send" && feedback.trim() !== "")
      onDecide({ kind: "change", feedback: feedback.trim() });
  });

  return (
    <Box flexDirection="column" height={height}>
      <Text wrap="truncate">
        <Text bold>arch edit</Text>
        <Text color={theme.muted}>{` › ${request}`}</Text>
      </Text>
      <Text wrap="truncate">{rationale}</Text>
      {shown.length === 0 && (
        <Text color={theme.muted}>No changes to modules, dependencies or flows.</Text>
      )}
      {shown.map((line) => (
        <Text key={line} wrap="truncate" color={theme.accent}>
          {line}
        </Text>
      ))}
      {hidden > 0 && <Text color={theme.muted}>{`… ${hidden} more`}</Text>}
      <Text wrap="truncate">
        <Text
          color={theme.accent}
        >{`${view.mode === "after" ? "After" : view.mode === "before" ? "Before" : "Before and after"}`}</Text>
        <Text color={theme.muted}>{` · ${impact}`}</Text>
      </Text>
      <Box flexGrow={1} flexDirection="column">
        <TextLines lines={cellLines(cells, { x: view.x, y: view.y, width, height: gridHeight })} />
      </Box>
      {mode === "feedback" && <Text wrap="truncate">{`change: ${feedback}▏`}</Text>}
      <Footer text={mode === "review" ? PROPOSAL_FOOTER : PROPOSAL_FEEDBACK_FOOTER} />
    </Box>
  );
};
