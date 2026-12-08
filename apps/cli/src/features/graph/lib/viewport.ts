import type { Box } from "@arch/graph";

export type Offset = { x: number; y: number };
export type Size = { width: number; height: number };

const MARGIN = 2;

const follow = (
  offset: number,
  start: number,
  length: number,
  view: number,
  total: number,
): number => {
  const max = Math.max(0, total - view);
  if (length + MARGIN * 2 > view) return Math.min(max, Math.max(0, start - MARGIN));
  if (start - MARGIN < offset) return Math.max(0, start - MARGIN);
  if (start + length + MARGIN > offset + view) return Math.min(max, start + length + MARGIN - view);
  return Math.min(max, offset);
};

export const followViewport = (
  offset: Offset,
  box: Box | undefined,
  view: Size,
  total: Size,
): Offset =>
  box === undefined
    ? { x: 0, y: 0 }
    : {
        x: follow(offset.x, box.x, box.w, view.width, total.width),
        y: follow(offset.y, box.y, box.h, view.height, total.height),
      };
