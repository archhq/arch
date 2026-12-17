import type { Cell, CellStyle } from "@arch/graph";
import { type TextLine, type TextRun, mergeRuns } from "@/shared/lib/text-runs.ts";
import { theme } from "@/shared/lib/theme.ts";

export type Window = { x: number; y: number; width: number; height: number };

const STYLE_COLORS: Record<CellStyle, string | undefined> = {
  empty: undefined,
  label: theme.muted,
  rule: theme.muted,
  detail: theme.muted,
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

const RULE: Cell = { char: "─", style: "rule" };

const stretch = (row: readonly Cell[], to: number): readonly Cell[] => {
  const at = row.findIndex((cell) => cell.style === "label");
  return at === -1 || row.length >= to
    ? row
    : [...row.slice(0, at - 1), ...Array<Cell>(to - row.length).fill(RULE), ...row.slice(at - 1)];
};

const runOf = (cell: Cell, selected: string | undefined): TextRun => {
  if (selected !== undefined && cell.box === selected) {
    return { text: cell.char, color: theme.selected, bold: cell.style !== "detail" };
  }
  if (selected !== undefined && cell.edges?.includes(selected) && cell.style !== "violation") {
    return { text: cell.char, color: theme.selected };
  }
  if (cell.style === "label") return { text: cell.char, color: theme.muted, bold: true };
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
      stretch(row, window.x + window.width)
        .slice(window.x, window.x + window.width)
        .map((cell) => runOf(cell, selected)),
    ),
  }));
