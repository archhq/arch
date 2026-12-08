import type { ReviewRow } from "@/features/init/lib/review-rows.ts";
import type { ReviewDecision } from "@/features/init/model/review-decision.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { InitReviewView } from "@/views/init/init-review-view.tsx";

export const launchInitReview = async (
  rows: ReviewRow[],
  streams: TuiStreams = {},
): Promise<ReviewDecision> => {
  let decision: ReviewDecision = { kind: "discard" };
  const tui = openTui(
    <InitReviewView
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
