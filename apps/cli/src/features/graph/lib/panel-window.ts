import type { TextLine } from "@/shared/lib/text-runs.ts";
import type { PanelRow } from "./module-panel-rows.ts";

export const panelTargets = (rows: readonly PanelRow[]): PanelRow[] =>
  rows.filter((row) => row.target !== undefined);

export const panelLines = (
  rows: readonly PanelRow[],
  height: number,
  focused: PanelRow | undefined,
): TextLine[] => {
  const at = focused ? rows.indexOf(focused) : 0;
  const start = Math.max(0, Math.min(at - height + 2, rows.length - height));
  return rows.slice(start, start + height).map((row) => ({
    key: row.key,
    runs: [
      {
        text: row.text,
        ...(row.color ? { color: row.color } : {}),
        ...(row.bold ? { bold: true } : {}),
        ...(row === focused ? { inverse: true } : {}),
      },
    ],
  }));
};
