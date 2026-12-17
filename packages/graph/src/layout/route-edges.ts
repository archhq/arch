import {
  DIRECTIONS,
  EAST,
  type Direction,
  NORTH,
  SOUTH,
  STEP,
  WEST,
  directionBetween,
  isHorizontal,
  opposite,
} from "./directions.ts";
import { createMinHeap } from "./min-heap.ts";
import type { Box } from "./place-boxes.ts";

export type Point = { x: number; y: number };
export type Route = {
  from: string;
  to: string;
  points: Point[];
  leave: Direction;
  enter: Direction;
};
export type RouteArea = {
  width: number;
  height: number;
  minX: number;
  maxX?: number;
  rules?: readonly number[];
  boxes: readonly Box[];
};
export type RouteRequest = { from: string; to: string };

const STEP_COST = 1;
const BEND_COST = 5;
const CROSS_COST = 3;
const OVERLAP_COST = 40;
const NEAR_BOX_COST = 1;
const OFF_CENTER_COST = 0.2;
const AWAY_PORT_COST = 16;
const SIDE_PORT_COST = 12;
const SAME_BAND_PORT_COST = 4;
const HORIZONTAL_USE = 1;
const VERTICAL_USE = 2;

type Port = Point & { direction: Direction };

const ports = (box: Box): Port[] => {
  const columns = Array.from({ length: box.w - 2 }, (_, index) => box.x + 1 + index);
  const rows = Array.from({ length: box.h - 2 }, (_, index) => box.y + 1 + index);
  return [
    ...columns.map((x) => ({ x, y: box.y + box.h, direction: SOUTH })),
    ...columns.map((x) => ({ x, y: box.y - 1, direction: NORTH })),
    ...rows.map((y) => ({ x: box.x - 1, y, direction: WEST })),
    ...rows.map((y) => ({ x: box.x + box.w, y, direction: EAST })),
  ];
};

const portCost = (port: Port, own: Box, other: Box): number => {
  const preferred = other.y > own.y ? SOUTH : other.y < own.y ? NORTH : undefined;
  const sideCost =
    preferred === undefined ? (isHorizontal(port.direction) ? 0 : SAME_BAND_PORT_COST) : 0;
  const awayCost =
    preferred === undefined
      ? 0
      : port.direction === preferred
        ? 0
        : isHorizontal(port.direction)
          ? SIDE_PORT_COST
          : AWAY_PORT_COST;
  const center = own.x + own.w / 2;
  return sideCost + awayCost + Math.abs(port.x + 0.5 - center) * OFF_CENTER_COST;
};

export const createRouter = (area: RouteArea) => {
  const { width, height } = area;
  const cells = width * height;
  const blocked = new Uint8Array(cells);
  const nearBox = new Uint8Array(cells);
  const used = new Uint8Array(cells);
  const at = (x: number, y: number) => y * width + x;
  const maxX = area.maxX ?? width;
  const inside = (x: number, y: number) => x >= area.minX && y >= 0 && x < maxX && y < height;
  for (const row of area.rules ?? []) {
    for (let x = area.minX; x < maxX; x++) used[at(x, row)]! |= HORIZONTAL_USE;
  }
  for (const box of area.boxes) {
    for (let y = box.y - 1; y <= box.y + box.h; y++) {
      for (let x = box.x - 1; x <= box.x + box.w; x++) {
        if (!inside(x, y)) continue;
        const isBox = x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
        if (isBox) blocked[at(x, y)] = 1;
        else nearBox[at(x, y)] = 1;
      }
    }
  }
  const enterCost = (cell: number, direction: Direction): number => {
    const same = isHorizontal(direction) ? HORIZONTAL_USE : VERTICAL_USE;
    if (used[cell]! & same) return OVERLAP_COST;
    if (used[cell]) return CROSS_COST;
    return 0;
  };
  const sink = cells * 4;

  const route = (source: Box, target: Box): Route => {
    const dist = new Float64Array(sink + 1).fill(Number.POSITIVE_INFINITY);
    const prev = new Int32Array(sink + 1).fill(-1);
    const heap = createMinHeap();
    const relax = (state: number, cost: number, from: number) => {
      if (cost >= dist[state]!) return;
      dist[state] = cost;
      prev[state] = from;
      heap.push(cost, state);
    };
    for (const port of ports(source)) {
      if (!inside(port.x, port.y)) continue;
      const cell = at(port.x, port.y);
      relax(
        cell * 4 + port.direction,
        portCost(port, source, target) + enterCost(cell, port.direction),
        -1,
      );
    }
    const arrivals = new Map<number, { port: Port; enter: Direction }>();
    for (const port of ports(target)) {
      if (inside(port.x, port.y)) {
        arrivals.set(at(port.x, port.y), { port, enter: opposite(port.direction) });
      }
    }
    for (let state = heap.pop(); state !== undefined && state !== sink; state = heap.pop()) {
      const cell = state >> 2;
      const heading = (state & 3) as Direction;
      const cost = dist[state]!;
      const arrival = arrivals.get(cell);
      if (arrival) {
        const bend = arrival.enter === heading ? 0 : BEND_COST + (used[cell] ? OVERLAP_COST : 0);
        relax(sink, cost + bend + portCost(arrival.port, target, source), state);
      }
      const x = cell % width;
      const y = (cell - x) / width;
      for (const direction of DIRECTIONS) {
        if (direction === opposite(heading)) continue;
        const [dx, dy] = STEP[direction];
        if (!inside(x + dx, y + dy)) continue;
        const next = at(x + dx, y + dy);
        if (blocked[next]) continue;
        const bend = direction === heading ? 0 : BEND_COST + (used[cell] ? OVERLAP_COST : 0);
        const extra = enterCost(next, direction) + (nearBox[next] ? NEAR_BOX_COST : 0);
        relax(next * 4 + direction, cost + STEP_COST + bend + extra, state);
      }
    }
    const states: number[] = [];
    for (let state = prev[sink]!; state !== -1; state = prev[state]!) states.unshift(state);
    const points = states.map((state) => {
      const cell = state >> 2;
      return { x: cell % width, y: Math.floor(cell / width) };
    });
    const last = points.at(-1)!;
    const enter = arrivals.get(at(last.x, last.y))!.enter;
    const leave = (states[0]! & 3) as Direction;
    for (const [index, point] of points.entries()) {
      const before = index === 0 ? opposite(leave) : directionBetween(point, points[index - 1]!);
      const after =
        index === points.length - 1 ? enter : directionBetween(point, points[index + 1]!);
      used[at(point.x, point.y)]! |= axisUse(before) | axisUse(after);
    }
    return { from: source.name, to: target.name, points, leave, enter };
  };
  return { route };
};

const axisUse = (direction: Direction): number =>
  isHorizontal(direction) ? HORIZONTAL_USE : VERTICAL_USE;

const distance = (area: RouteArea, request: RouteRequest): number => {
  const box = (name: string) => area.boxes.find((candidate) => candidate.name === name)!;
  const [a, b] = [box(request.from), box(request.to)];
  return Math.abs(a.x + a.w / 2 - (b.x + b.w / 2)) + Math.abs(a.y - b.y);
};

export const routeEdges = (area: RouteArea, requests: readonly RouteRequest[]): Route[] => {
  const router = createRouter(area);
  const boxes = new Map(area.boxes.map((box) => [box.name, box]));
  return [...requests]
    .map((request) => ({ request, length: distance(area, request) }))
    .sort(
      (left, right) =>
        left.length - right.length ||
        left.request.from.localeCompare(right.request.from) ||
        left.request.to.localeCompare(right.request.to),
    )
    .map(({ request }) => router.route(boxes.get(request.from)!, boxes.get(request.to)!));
};
