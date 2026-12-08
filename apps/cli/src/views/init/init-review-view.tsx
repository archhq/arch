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

  const act = (action: ReviewAction) => {
    switch (action.type) {
      case "write":
        return onDecide({ kind: "write" });
      case "discard":
        return onDecide({ kind: "discard" });
      case "refine":
        return setMode("feedback");
      case "back":
        return setMode("review");
      case "scroll":
        return setOffset((current) => Math.min(maxOffset, Math.max(0, current + action.by)));
      case "type":
        return setFeedback((current) => current + action.text);
      case "erase":
        return setFeedback((current) => current.slice(0, -1));
      case "send":
        return feedback.trim() === ""
          ? undefined
          : onDecide({ kind: "refine", feedback: feedback.trim() });
      case "none":
        return undefined;
    }
  };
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
