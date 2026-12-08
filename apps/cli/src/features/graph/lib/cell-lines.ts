import type { Cell, CellStyle } from "@arch/graph";
import { type TextLine, type TextRun, mergeRuns } from "@/shared/lib/text-runs.ts";
import { theme } from "@/shared/lib/theme.ts";

export type Window = { x: number; y: number; width: number; height: number };

const STYLE_COLORS: Record<CellStyle, string | undefined> = {
  empty: undefined,
  label: theme.muted,
  box: undefined,
  kept: theme.muted,
  added: theme.ok,
  removed: theme.error,
  moved: theme.warning,
  changed: theme.accent,
  ok: undefined,
  contract: theme.contract,
  unbacked: theme.muted,
  undeclared: theme.undeclared,
  violation: theme.error,
};

const runOf = (cell: Cell, selected: string | undefined): TextRun => {
  if (selected !== undefined && cell.box === selected) {
    return { text: cell.char, color: theme.selected, bold: true };
  }
  const color = STYLE_COLORS[cell.style];
  return color ? { text: cell.char, color } : { text: cell.char };
};

export const cellLines = (
  cells: readonly Cell[][],
  window: Window,
  selected?: string,
): TextLine[] =>
  cells.slice(window.y, window.y + window.height).map((row, index) => ({
    key: `row-${window.y + index}`,
    runs: mergeRuns(
      row.slice(window.x, window.x + window.width).map((cell) => runOf(cell, selected)),
    ),
  }));
