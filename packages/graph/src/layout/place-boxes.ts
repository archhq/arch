export type Box = {
  name: string;
  layer: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines?: string[];
};
export type Label = { text: string; x: number; y: number };
export type Placement = {
  boxes: Box[];
  labels: Label[];
  width: number;
  height: number;
  minX: number;
  maxX: number;
};

export const BOX_HEIGHT = 3;
export const MIN_BOX_WIDTH = 9;
const BOX_PADDING = 4;
const GUTTER = 6;
const MARGIN_X = 3;
const MARGIN_Y = 2;
const RULE_ABOVE_BOX = 2;
const LABEL_GAP = 2;
const MIN_X = 1;

export type PlacedBand = { layer: string; nodes: string[] };
export type Details = ReadonlyMap<string, readonly string[]>;

const widest = (name: string, lines: readonly string[]): number =>
  Math.max(name.length, ...lines.map((line) => line.length));

const boxWidth = (name: string, lines: readonly string[]): number =>
  Math.max(MIN_BOX_WIDTH, widest(name, lines) + BOX_PADDING);

const boxHeight = (lines: readonly string[]): number => BOX_HEIGHT + lines.length;

const bandWidth = (nodes: readonly string[], details: Details): number =>
  nodes.reduce((sum, name) => sum + boxWidth(name, details.get(name) ?? []), 0) +
  GUTTER * (nodes.length - 1);

export const placeBoxes = (
  bands: readonly PlacedBand[],
  channels: readonly number[],
  details: Details = new Map(),
): Placement => {
  const labelWidth = Math.max(0, ...bands.map((band) => band.layer.length));
  const minX = MIN_X;
  const originX = minX + MARGIN_X;
  const widestBand = Math.max(0, ...bands.map((band) => bandWidth(band.nodes, details)));
  const maxX = originX + widestBand + MARGIN_X;
  const width = maxX + labelWidth + LABEL_GAP;
  const boxes: Box[] = [];
  const labels: Label[] = [];
  let y = MARGIN_Y;
  bands.forEach((band, index) => {
    let x = originX + Math.floor((widestBand - bandWidth(band.nodes, details)) / 2);
    let tallest = BOX_HEIGHT;
    for (const name of band.nodes) {
      const lines = details.get(name) ?? [];
      const w = boxWidth(name, lines);
      const h = boxHeight(lines);
      tallest = Math.max(tallest, h);
      boxes.push({
        name,
        layer: band.layer,
        x,
        y,
        w,
        h,
        ...(lines.length > 0 ? { lines: [...lines] } : {}),
      });
      x += w + GUTTER;
    }
    labels.push({ text: band.layer, x: width - band.layer.length, y: y - RULE_ABOVE_BOX });
    y += tallest + (channels[index] ?? 0);
  });
  return { boxes, labels, width, height: y + MARGIN_Y - 1, minX, maxX };
};
