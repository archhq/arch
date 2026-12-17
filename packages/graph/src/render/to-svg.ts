import type { FlowSequence } from "../flows/layout-sequence.ts";
import { STEP } from "../layout/directions.ts";
import type { GraphLayout, PaintStyles } from "../layout/layout-graph.ts";
import type { BoxStyle, LineStyle } from "../layout/paint-grid.ts";
import type { ArchGraph, GraphEdge } from "../model/build-graph.ts";
import { escapeXml } from "./escape-xml.ts";

export const CELL_WIDTH = 9;
export const CELL_HEIGHT = 18;
const BOX_RADIUS = 4;
const FONT_SIZE = 14;
const DASHED: ReadonlySet<LineStyle> = new Set(["violation", "unbacked", "removed"]);

const cx = (x: number): number => x * CELL_WIDTH + CELL_WIDTH / 2;
const cy = (y: number): number => y * CELL_HEIGHT + CELL_HEIGHT / 2;

const edgeTitle = (edge: GraphEdge): string => {
  const why = edge.violations.length > 0 ? ` — breaks ${edge.violations.join(", ")}` : "";
  const via = edge.contracts.length > 0 ? ` via ${edge.contracts.join(", ")}` : "";
  return `${edge.from} → ${edge.to}: ${edge.status}${via}${why}`;
};

const svgOpen = (width: number, height: number, label: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" class="arch-svg" role="img" aria-label="${escapeXml(label)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;

const LINE_STYLES: readonly LineStyle[] = [
  "ok",
  "contract",
  "undeclared",
  "unbacked",
  "violation",
  "added",
  "removed",
  "moved",
  "changed",
  "kept",
];

const markerId = (idPrefix: string, style: LineStyle): string => `${idPrefix}-arrow-${style}`;

const markers = (idPrefix: string): string =>
  `<defs>${LINE_STYLES.map(
    (style) =>
      `<marker id="${markerId(idPrefix, style)}" class="line-${style}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker>`,
  ).join("")}</defs>`;

export const graphSvg = (
  graph: ArchGraph,
  layout: GraphLayout,
  styles: PaintStyles = {},
  idPrefix = "graph",
): string => {
  const width = layout.width * CELL_WIDTH;
  const height = layout.height * CELL_HEIGHT;
  const nodes = new Map(graph.nodes.map((node) => [node.name, node]));
  const parts = [
    svgOpen(width, height, `${graph.name} module graph`),
    markers(escapeXml(idPrefix)),
  ];
  for (const label of layout.labels) {
    parts.push(
      `<line class="layer-rule" x1="0" x2="${(label.x - 1) * CELL_WIDTH}" y1="${cy(label.y)}" y2="${cy(label.y)}" stroke="currentColor" stroke-opacity=".25"/>`,
      `<text class="layer" x="${label.x * CELL_WIDTH}" y="${cy(label.y) + FONT_SIZE / 3}">${escapeXml(label.text)}</text>`,
    );
  }
  for (const route of layout.routes) {
    const style = styles.line?.(route.edge) ?? route.edge.status;
    const [lx, ly] = STEP[route.leave];
    const first = route.points[0]!;
    const last = route.points.at(-1)!;
    const [ex, ey] = STEP[route.enter];
    const start = {
      x: cx(first.x) - (lx * CELL_WIDTH) / 2,
      y: cy(first.y) - (ly * CELL_HEIGHT) / 2,
    };
    const end = { x: cx(last.x) + (ex * CELL_WIDTH) / 2, y: cy(last.y) + (ey * CELL_HEIGHT) / 2 };
    const points = [
      start,
      ...route.points.map((point) => ({ x: cx(point.x), y: cy(point.y) })),
      end,
    ]
      .map((point) => `${point.x},${point.y}`)
      .join(" ");
    const dash = DASHED.has(style) ? ' stroke-dasharray="5 4"' : "";
    parts.push(
      `<polyline class="edge line-${style}" data-from="${escapeXml(route.from)}" data-to="${escapeXml(route.to)}" points="${points}" fill="none"${dash} marker-end="url(#${markerId(escapeXml(idPrefix), style)})"><title>${escapeXml(edgeTitle(route.edge))}</title></polyline>`,
    );
  }
  for (const box of layout.boxes) {
    const node = nodes.get(box.name)!;
    const style: BoxStyle = styles.box?.(node) ?? "box";
    const x = box.x * CELL_WIDTH;
    const y = box.y * CELL_HEIGHT;
    parts.push(
      `<g class="module box-${style}" data-module="${escapeXml(box.name)}"><title>${escapeXml(`${node.name} · ${node.layer} · ${node.path} · ${node.files} files`)}</title><rect x="${x + 1}" y="${y + CELL_HEIGHT / 2}" width="${box.w * CELL_WIDTH - 2}" height="${(box.h - 1) * CELL_HEIGHT}" rx="${BOX_RADIUS}"/><text x="${x + (box.w * CELL_WIDTH) / 2}" y="${cy(box.y + 1) + FONT_SIZE / 3}" text-anchor="middle">${escapeXml(box.name)}</text></g>`,
    );
  }
  parts.push("</svg>");
  return parts.join("");
};

export const sequenceSvg = (sequence: FlowSequence, label: string): string => {
  const width = sequence.width * CELL_WIDTH;
  const height = sequence.rows.length * CELL_HEIGHT;
  const lines = sequence.rows.map((row, index) => {
    const spans: string[] = [];
    let at = 0;
    while (at < row.cells.length) {
      const style = row.cells[at]!.style;
      let text = "";
      while (at < row.cells.length && row.cells[at]!.style === style) text += row.cells[at++]!.char;
      spans.push(
        style === "empty"
          ? escapeXml(text)
          : `<tspan class="seq-${style}">${escapeXml(text)}</tspan>`,
      );
    }
    return `<text x="0" y="${cy(index) + FONT_SIZE / 3}" xml:space="preserve">${spans.join("")}</text>`;
  });
  return `${svgOpen(width, height, label)}<g class="sequence">${lines.join("")}</g></svg>`;
};
