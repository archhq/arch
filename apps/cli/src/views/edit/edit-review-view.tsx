import { type Cases, ignore, match } from "@arch/schema";
import { Box, Text } from "ink";
import { useState } from "react";
import { useEditReviewKeys } from "@/features/edit/hooks/use-edit-review-keys.ts";
import {
  EDIT_FEEDBACK_FOOTER,
  EDIT_REVIEW_FOOTER,
  type EditReviewAction,
} from "@/features/edit/lib/edit-review-keymap.ts";
import type { EditRow } from "@/features/edit/lib/edit-review-rows.ts";
import type { EditDecision, EditReviewMode } from "@/features/edit/model/edit-decision.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { theme } from "@/shared/lib/theme.ts";

type Props = { rows: EditRow[]; onDecide: (decision: EditDecision) => void };

const CHROME_ROWS = 3;

export const EditReviewView = ({ rows, onDecide }: Props) => {
  const { height } = useScreen();
  const [mode, setMode] = useState<EditReviewMode>("review");
  const [feedback, setFeedback] = useState("");
  const [offset, setOffset] = useState(0);
  const visible = Math.max(1, height - CHROME_ROWS);
  const maxOffset = Math.max(0, rows.length - visible);

  const handlers: Cases<"type", EditReviewAction, void> = {
    apply: () => onDecide({ kind: "apply" }),
    migrate: () => onDecide({ kind: "migrate" }),
    diff: () => onDecide({ kind: "diff" }),
    discard: () => onDecide({ kind: "discard" }),
    change: () => setMode("feedback"),
    back: () => setMode("review"),
    scroll: (action) =>
      setOffset((current) => Math.min(maxOffset, Math.max(0, current + action.by))),
    type: (action) => setFeedback((current) => current + action.text),
    erase: () => setFeedback((current) => current.slice(0, -1)),
    send: () => {
      if (feedback.trim() !== "") onDecide({ kind: "change", feedback: feedback.trim() });
    },
    none: ignore,
  };
  useEditReviewKeys(mode, (action) => match(action, "type", handlers));

  return (
    <Box flexDirection="column">
      <Text bold wrap="truncate">
        arch edit · review the proposed change
      </Text>
      {rows.slice(offset, offset + visible).map((row) => (
        <Text key={row.key} wrap="truncate" {...(row.color ? { color: row.color } : {})}>
          {row.text}
        </Text>
      ))}
      {mode === "feedback" && <Text wrap="truncate">{`change: ${feedback}▏`}</Text>}
      <Text color={theme.muted} wrap="truncate">
        {mode === "review" ? EDIT_REVIEW_FOOTER : EDIT_FEEDBACK_FOOTER}
      </Text>
    </Box>
  );
};
