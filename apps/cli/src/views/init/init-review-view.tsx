import { type Cases, ignore, match } from "@arch/schema";
import { Box, Text } from "ink";
import { useState } from "react";
import { useReviewKeys } from "@/features/init/hooks/use-review-keys.ts";
import {
  FEEDBACK_FOOTER,
  REVIEW_FOOTER,
  type ReviewAction,
} from "@/features/init/lib/review-keymap.ts";
import type { ReviewRow } from "@/features/init/lib/review-rows.ts";
import type { ReviewDecision, ReviewMode } from "@/features/init/model/review-decision.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { theme } from "@/shared/lib/theme.ts";

type Props = { rows: ReviewRow[]; onDecide: (decision: ReviewDecision) => void };

const CHROME_ROWS = 3;

export const InitReviewView = ({ rows, onDecide }: Props) => {
  const { height } = useScreen();
  const [mode, setMode] = useState<ReviewMode>("review");
  const [feedback, setFeedback] = useState("");
  const [offset, setOffset] = useState(0);
  const visible = Math.max(1, height - CHROME_ROWS);
  const maxOffset = Math.max(0, rows.length - visible);

  const handlers: Cases<"type", ReviewAction, void> = {
    write: () => onDecide({ kind: "write" }),
    discard: () => onDecide({ kind: "discard" }),
    refine: () => setMode("feedback"),
    back: () => setMode("review"),
    scroll: (action) =>
      setOffset((current) => Math.min(maxOffset, Math.max(0, current + action.by))),
    type: (action) => setFeedback((current) => current + action.text),
    erase: () => setFeedback((current) => current.slice(0, -1)),
    send: () => {
      if (feedback.trim() !== "") onDecide({ kind: "refine", feedback: feedback.trim() });
    },
    none: ignore,
  };
  const act = (action: ReviewAction) => match(action, "type", handlers);
  useReviewKeys(mode, act);

  const shown = rows.slice(offset, offset + visible);
  const footer = mode === "review" ? REVIEW_FOOTER : FEEDBACK_FOOTER;
  return (
    <Box flexDirection="column">
      {shown.map((row) => (
        <Text key={row.key} wrap="truncate" {...(row.color ? { color: row.color } : {})}>
          {row.text}
        </Text>
      ))}
      {mode === "feedback" && <Text wrap="truncate">{`change: ${feedback}▏`}</Text>}
      <Text color={theme.muted} wrap="truncate">
        {footer}
      </Text>
    </Box>
  );
};
