import type { FlowSequence, SequenceStyle } from "@arch/graph";
import { type TextLine, mergeRuns } from "@/shared/lib/text-runs.ts";
import { theme } from "@/shared/lib/theme.ts";

const STYLE_COLORS: Record<SequenceStyle, string | undefined> = {
  empty: undefined,
  participant: undefined,
  lifeline: theme.muted,
  label: undefined,
  runtime: theme.muted,
  edge: theme.ok,
  contract: theme.contract,
  event: theme.contract,
  missing: theme.warning,
};

export const sequenceLines = (sequence: FlowSequence, selected: number): TextLine[] =>
  sequence.rows.map((row) => {
    const isSelected = row.step === selected;
    return {
      key: row.key,
      runs: mergeRuns(
        row.cells.map((cell) => {
          const color =
            isSelected && cell.style === "label" ? theme.selected : STYLE_COLORS[cell.style];
          return {
            text: cell.char,
            ...(color ? { color } : {}),
            ...(cell.style === "participant" || (isSelected && cell.style === "label")
              ? { bold: true }
              : {}),
          };
        }),
      ),
    };
  });
