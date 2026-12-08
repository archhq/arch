import type { AskUserInput } from "@arch/mcp";
import type { EditRow } from "@/features/edit/lib/edit-review-rows.ts";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { EditReviewView } from "@/views/edit/edit-review-view.tsx";
import { QuestionView } from "@/views/edit/question-view.tsx";

export const launchEditReview = async (
  rows: EditRow[],
  streams: TuiStreams = {},
): Promise<EditDecision> => {
  let decision: EditDecision = { kind: "discard" };
  const tui = openTui(
    <EditReviewView
      rows={rows}
      onDecide={(chosen) => {
        decision = chosen;
        tui.close();
      }}
    />,
    streams,
  );
  await tui.done;
  return decision;
};

export const launchQuestion = async (
  input: AskUserInput,
  streams: TuiStreams = {},
): Promise<string | undefined> => {
  let answer: string | undefined;
  const tui = openTui(
    <QuestionView
      question={input.question}
      options={input.options ?? []}
      onAnswer={(given) => {
        answer = given;
        tui.close();
      }}
    />,
    streams,
  );
  await tui.done;
  return answer;
};
