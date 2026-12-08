export type Direction = 0 | 1 | 2 | 3;

export const NORTH: Direction = 0;
export const EAST: Direction = 1;
export const SOUTH: Direction = 2;
export const WEST: Direction = 3;
export const DIRECTIONS: readonly Direction[] = [NORTH, EAST, SOUTH, WEST];

export const STEP: Record<Direction, readonly [number, number]> = {
  0: [0, -1],
  1: [1, 0],
  2: [0, 1],
  3: [-1, 0],
};

export const opposite = (direction: Direction): Direction => ((direction + 2) % 4) as Direction;

export const isHorizontal = (direction: Direction): boolean =>
  direction === EAST || direction === WEST;

export const directionBetween = (
  from: { x: number; y: number },
  to: { x: number; y: number },
): Direction => {
  if (to.x > from.x) return EAST;
  if (to.x < from.x) return WEST;
  return to.y > from.y ? SOUTH : NORTH;
};
