export type Box = { name: string; layer: string; x: number; y: number; w: number; h: number };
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

const boxWidth = (name: string): number => Math.max(MIN_BOX_WIDTH, name.length + BOX_PADDING);

const bandWidth = (nodes: readonly string[]): number =>
  nodes.reduce((sum, name) => sum + boxWidth(name), 0) + GUTTER * (nodes.length - 1);

export const placeBoxes = (
  bands: readonly PlacedBand[],
  channels: readonly number[],
): Placement => {
  const labelWidth = Math.max(0, ...bands.map((band) => band.layer.length));
  const minX = MIN_X;
  const originX = minX + MARGIN_X;
  const widest = Math.max(0, ...bands.map((band) => bandWidth(band.nodes)));
  const maxX = originX + widest + MARGIN_X;
  const width = maxX + labelWidth + LABEL_GAP;
  const boxes: Box[] = [];
  const labels: Label[] = [];
  let y = MARGIN_Y;
  bands.forEach((band, index) => {
    let x = originX + Math.floor((widest - bandWidth(band.nodes)) / 2);
    for (const name of band.nodes) {
      const w = boxWidth(name);
      boxes.push({ name, layer: band.layer, x, y, w, h: BOX_HEIGHT });
      x += w + GUTTER;
    }
    labels.push({ text: band.layer, x: width - band.layer.length, y: y - RULE_ABOVE_BOX });
    y += BOX_HEIGHT + (channels[index] ?? 0);
  });
  return { boxes, labels, width, height: y + MARGIN_Y - 1, minX, maxX };
};
