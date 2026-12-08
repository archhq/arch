import { Box, Text } from "ink";
import type { TextLine, TextRun } from "@/shared/lib/text-runs.ts";

type Props = { lines: readonly TextLine[] };

const lookOf = (run: TextRun) => ({
  ...(run.color ? { color: run.color } : {}),
  ...(run.bold ? { bold: true } : {}),
  ...(run.inverse ? { inverse: true } : {}),
});

export const TextLines = ({ lines }: Props) => (
  <Box flexDirection="column">
    {lines.map((line) => (
      <Text key={line.key} wrap="truncate">
        {line.runs.map((run, index) => (
          <Text key={index} {...lookOf(run)}>
            {run.text}
          </Text>
        ))}
      </Text>
    ))}
  </Box>
);
