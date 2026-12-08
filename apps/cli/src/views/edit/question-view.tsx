import { Box, Text } from "ink";
import { useState } from "react";
import { useQuestionKeys } from "@/features/edit/hooks/use-question-keys.ts";
import { questionFooter } from "@/features/edit/lib/question-keymap.ts";
import {
  type QuestionAction,
  answerOf,
  initialQuestionState,
  reduceQuestion,
} from "@/features/edit/model/question-state.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";

type Props = {
  question: string;
  options: readonly string[];
  onAnswer: (answer: string | undefined) => void;
};

export const QuestionView = ({ question, options, onAnswer }: Props) => {
  const [state, setState] = useState(initialQuestionState);

  const act = (action: QuestionAction) => {
    if (action.type === "skip") return onAnswer(undefined);
    if (action.type === "answer") {
      const answer = answerOf(state, options);
      if (answer !== undefined) onAnswer(answer);
      return;
    }
    setState((current) => reduceQuestion(current, action, options));
  };
  useQuestionKeys(act);

  const typing = state.text !== "";
  return (
    <Box flexDirection="column">
      <Text bold wrap="truncate">
        arch edit · the agent asks
      </Text>
      <Text wrap="wrap">{question}</Text>
      {options.map((option, index) => {
        const chosen = !typing && index === state.selected;
        return (
          <Text key={option} wrap="truncate" {...(chosen ? { color: theme.selected } : {})}>
            {`${chosen ? glyphs.cursor : " "} ${index + 1}. ${option}`}
          </Text>
        );
      })}
      <Text wrap="truncate">{`answer: ${state.text}▏`}</Text>
      <Text color={theme.muted} wrap="truncate">
        {questionFooter(options.length > 0)}
      </Text>
    </Box>
  );
};
