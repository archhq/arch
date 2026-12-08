import type { Box } from "@arch/graph";

export type Heading = "up" | "down" | "left" | "right";

const centerX = (box: Box): number => box.x + box.w / 2;

const sideways = (boxes: readonly Box[], current: Box, step: number): Box | undefined => {
  const band = boxes.filter((box) => box.y === current.y).sort((left, right) => left.x - right.x);
  return band[band.indexOf(current) + step];
};

const vertical = (boxes: readonly Box[], current: Box, isUp: boolean): Box | undefined => {
  const rows = [...new Set(boxes.map((box) => box.y))].sort((left, right) => left - right);
  const row = rows[rows.indexOf(current.y) + (isUp ? -1 : 1)];
  if (row === undefined) return undefined;
  return boxes
    .filter((box) => box.y === row)
    .sort(
      (left, right) =>
        Math.abs(centerX(left) - centerX(current)) - Math.abs(centerX(right) - centerX(current)) ||
        left.x - right.x,
    )[0];
};

const MOVES: Record<Heading, (boxes: readonly Box[], current: Box) => Box | undefined> = {
  left: (boxes, current) => sideways(boxes, current, -1),
  right: (boxes, current) => sideways(boxes, current, 1),
  up: (boxes, current) => vertical(boxes, current, true),
  down: (boxes, current) => vertical(boxes, current, false),
};

export const neighborOf = (boxes: readonly Box[], selected: string, heading: Heading): string => {
  const current = boxes.find((box) => box.name === selected);
  if (!current) return selected;
  return MOVES[heading](boxes, current)?.name ?? selected;
};

export const stepInList = (
  order: readonly string[],
  selected: string,
  heading: Heading,
): string => {
  const step = heading === "up" ? -1 : heading === "down" ? 1 : 0;
  return order[order.indexOf(selected) + step] ?? selected;
};
