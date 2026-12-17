import type { EdgeStatus } from "../model/build-graph.ts";
import { type Direction, STEP, directionBetween, opposite } from "./directions.ts";
import type { Box, Label } from "./place-boxes.ts";
import type { Route } from "./route-edges.ts";

export const DIFF_MARKS = ["added", "removed", "moved", "changed", "kept"] as const;
export type DiffMark = (typeof DIFF_MARKS)[number];
export type LineStyle = EdgeStatus | DiffMark;
export type BoxStyle = "box" | DiffMark;
export type CellStyle = "empty" | "label" | "rule" | "detail" | BoxStyle | LineStyle;
export type Cell = { char: string; style: CellStyle; box?: string; edges?: string[] };

export type PaintInput = {
  width: number;
  height: number;
  boxes: readonly Box[];
  labels: readonly Label[];
  routes: readonly (Route & { style: LineStyle })[];
  boxStyle?: (box: Box) => BoxStyle;
};

const BIT: Record<Direction, number> = { 0: 1, 1: 2, 2: 4, 3: 8 };
const LINE_CHARS: Record<number, string> = {
  3: "└",
  5: "│",
  6: "┌",
  7: "├",
  9: "┘",
  10: "─",
  11: "┴",
  12: "┐",
  13: "┤",
  14: "┬",
  15: "┼",
};
const DASHED: Record<number, string> = { 5: "╎", 10: "╌" };
const ARROWS: Record<Direction, string> = { 0: "▲", 1: "▶", 2: "▼", 3: "◀" };
const TEES: Record<Direction, string> = { 0: "┴", 1: "├", 2: "┬", 3: "┤" };
const PRIORITY: Record<LineStyle, number> = {
  ok: 1,
  kept: 1,
  contract: 2,
  unbacked: 3,
  added: 4,
  moved: 4,
  changed: 4,
  undeclared: 4,
  removed: 5,
  violation: 5,
};
const DASHED_STYLES: ReadonlySet<LineStyle> = new Set(["violation", "unbacked", "removed"]);

const paintBox = (grid: Cell[][], box: Box, style: BoxStyle) => {
  const put = (x: number, y: number, char: string) => {
    grid[y]![x] = { char, style, box: box.name };
  };
  const right = box.x + box.w - 1;
  const bottom = box.y + box.h - 1;
  for (let y = box.y; y <= bottom; y++) {
    for (let x = box.x; x <= right; x++) {
      const isTop = y === box.y;
      const isBottom = y === bottom;
      const isSide = x === box.x || x === right;
      if (isTop || isBottom) {
        const corner = x === box.x ? (isTop ? "┌" : "└") : x === right ? (isTop ? "┐" : "┘") : "─";
        put(x, y, corner);
      } else put(x, y, isSide ? "│" : " ");
    }
  }
  const name = box.name.slice(0, box.w - 2);
  const start = box.x + Math.floor((box.w - name.length) / 2);
  [...name].forEach((char, index) => put(start + index, box.y + 1, char));
  (box.lines ?? []).forEach((line, row) => {
    [...line].slice(0, box.w - 4).forEach((char, index) => {
      grid[box.y + 2 + row]![box.x + 2 + index] = { char, style: "detail", box: box.name };
    });
  });
};

export const paintGrid = (input: PaintInput): Cell[][] => {
  const grid: Cell[][] = Array.from({ length: input.height }, () =>
    Array.from({ length: input.width }, () => ({ char: " ", style: "empty" as CellStyle })),
  );
  for (const label of input.labels) {
    for (let x = 0; x < label.x - 1; x++) grid[label.y]![x] = { char: "─", style: "rule" };
    [...label.text].forEach((char, index) => {
      grid[label.y]![label.x + index] = { char, style: "label" };
    });
  }
  for (const box of input.boxes) paintBox(grid, box, input.boxStyle?.(box) ?? "box");
  const masks = new Map<
    string,
    { mask: number; style: LineStyle; arrow?: Direction; edges: Set<string> }
  >();
  const key = (x: number, y: number) => `${x},${y}`;
  for (const route of input.routes) {
    route.points.forEach((point, index) => {
      const before =
        index === 0 ? opposite(route.leave) : directionBetween(point, route.points[index - 1]!);
      const after =
        index === route.points.length - 1
          ? route.enter
          : directionBetween(point, route.points[index + 1]!);
      const existing = masks.get(key(point.x, point.y));
      const style =
        existing && PRIORITY[existing.style] >= PRIORITY[route.style]
          ? existing.style
          : route.style;
      const isEnd = index === route.points.length - 1;
      masks.set(key(point.x, point.y), {
        mask: (existing?.mask ?? 0) | BIT[before] | BIT[after],
        style,
        edges: new Set([...(existing?.edges ?? []), route.from, route.to]),
        ...(isEnd
          ? { arrow: route.enter }
          : existing?.arrow === undefined
            ? {}
            : { arrow: existing.arrow }),
      });
    });
    const first = route.points[0]!;
    const [dx, dy] = STEP[route.leave];
    const frame = grid[first.y - dy]![first.x - dx]!;
    grid[first.y - dy]![first.x - dx] = { ...frame, char: TEES[route.leave] };
  }
  for (const [at, cell] of masks) {
    const [x, y] = at.split(",").map(Number) as [number, number];
    const char =
      cell.arrow !== undefined
        ? ARROWS[cell.arrow]
        : ((DASHED_STYLES.has(cell.style) ? DASHED[cell.mask] : undefined) ??
          LINE_CHARS[cell.mask] ??
          "┼");
    grid[y]![x] = { char, style: cell.style, edges: [...cell.edges] };
  }
  return grid;
};

export const gridToText = (grid: readonly Cell[][]): string =>
  grid
    .map((row) =>
      row
        .map((cell) => cell.char)
        .join("")
        .trimEnd(),
    )
    .join("\n");
