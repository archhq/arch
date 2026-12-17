import type { AskUserInput } from "@arch/mcp";
import type { DiffViews } from "@arch/graph";
import type { EditDecision } from "@/features/edit/model/edit-decision.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { ProposalView } from "@/views/edit/proposal-view.tsx";
import { QuestionView } from "@/views/edit/question-view.tsx";

export type ProposalShown = {
  views: DiffViews;
  request: string;
  rationale: string;
  impact: string;
  tasks: { key: string; title: string; dependsOn: string[] }[];
  note?: string;
};

export const launchProposal = async (
  proposal: ProposalShown,
  streams: TuiStreams = {},
): Promise<EditDecision> => {
  let decision: EditDecision = { kind: "discard" };
  const tui = openTui(
    <ProposalView
      {...proposal}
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
