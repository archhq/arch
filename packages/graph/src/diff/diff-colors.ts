import type { DiffMark } from "../layout/paint-grid.ts";

export const DIFF_COLORS: Record<DiffMark, string> = {
  added: "#1f8a3b",
  removed: "#d0312d",
  moved: "#d08a00",
  changed: "#2f6fdb",
  kept: "#999999",
};

export const isDiffMark = (style: string): style is DiffMark => Object.hasOwn(DIFF_COLORS, style);
