import type { StepEvidenceKind } from "@arch/rules";
import type { FlowStep } from "../model/build-graph.ts";

export type SequenceStyle = "empty" | "participant" | "lifeline" | "label" | StepEvidenceKind;
export type SequenceCell = { char: string; style: SequenceStyle };
export type SequenceRow = { key: string; step?: number; cells: SequenceCell[] };
export type FlowSequence = {
  participants: string[];
  steps: FlowStep[];
  backed: number;
  rows: SequenceRow[];
  width: number;
};

const LEFT_MARGIN = 1;
const MIN_GAP = 12;
const LABEL_PAD = 4;
const MARKER_GAP = 3;
const SELF = "↺";

const MARKERS: Record<StepEvidenceKind, (contract: string | undefined) => string> = {
  runtime: () => "⚙ runtime",
  edge: (contract) => (contract ? `≡ edge · ${contract}` : "≡ edge"),
  contract: (contract) => `◆ ${contract}`,
  event: (contract) => `◇ ${contract} event`,
  missing: () => "! no edge",
};

export const stepMarker = (step: FlowStep): string =>
  MARKERS[step.evidence.kind](step.evidence.contract);

export const participantsOf = (steps: readonly FlowStep[]): string[] => [
  ...new Set(steps.flatMap((step) => [step.from, step.to])),
];

const columnsFor = (participants: readonly string[], steps: readonly FlowStep[]): number[] => {
  const xs: number[] = [];
  participants.forEach((name, index) => {
    if (index === 0) {
      xs.push(LEFT_MARGIN + Math.floor(name.length / 2));
      return;
    }
    const previous = participants[index - 1]!;
    const gap = Math.ceil(previous.length / 2) + Math.ceil(name.length / 2) + MARKER_GAP;
    xs.push(xs[index - 1]! + Math.max(MIN_GAP, gap));
  });
  const spans = steps
    .map((step) => {
      const [a, b] = [participants.indexOf(step.from), participants.indexOf(step.to)].sort(
        (l, r) => l - r,
      );
      return { a: a!, b: b!, need: step.message.length + LABEL_PAD };
    })
    .filter((span) => span.a !== span.b)
    .sort((left, right) => left.b - left.a - (right.b - right.a));
  for (const span of spans) {
    const deficit = span.need - (xs[span.b]! - xs[span.a]!);
    if (deficit <= 0) continue;
    for (let index = span.b; index < xs.length; index++) xs[index]! += deficit;
  }
  return xs;
};

const blankRow = (width: number): SequenceCell[] =>
  Array.from({ length: width }, () => ({ char: " ", style: "empty" as SequenceStyle }));

const write = (cells: SequenceCell[], x: number, text: string, style: SequenceStyle) => {
  [...text].forEach((char, index) => {
    if (x + index < cells.length) cells[x + index] = { char, style };
  });
};

export const layoutSequence = (steps: readonly FlowStep[]): FlowSequence => {
  const participants = participantsOf(steps);
  const xs = columnsFor(participants, steps);
  const lastName = participants.at(-1) ?? "";
  const markerX = (xs.at(-1) ?? 0) + Math.ceil(lastName.length / 2) + MARKER_GAP;
  const markers = steps.map(stepMarker);
  const width = markerX + Math.max(0, ...markers.map((marker) => marker.length)) + 1;
  const lifelines = () => {
    const cells = blankRow(width);
    for (const x of xs) cells[x] = { char: "│", style: "lifeline" };
    return cells;
  };
  const header = blankRow(width);
  participants.forEach((name, index) =>
    write(header, xs[index]! - Math.floor(name.length / 2), name, "participant"),
  );
  const rows: SequenceRow[] = [
    { key: "header", cells: header },
    { key: "top", cells: lifelines() },
  ];
  steps.forEach((step, index) => {
    const [from, to] = [xs[participants.indexOf(step.from)]!, xs[participants.indexOf(step.to)]!];
    const kind = step.evidence.kind;
    const label = lifelines();
    const arrow = lifelines();
    if (from === to) {
      write(label, from + 2, `${SELF} ${step.message}`, "label");
    } else {
      const [left, right] = from < to ? [from, to] : [to, from];
      write(label, left + 2, step.message, "label");
      const line = kind === "missing" ? "╌" : "─";
      write(arrow, left + 1, line.repeat(right - left - 1), kind);
      write(arrow, from < to ? right - 1 : left + 1, from < to ? "▶" : "◀", kind);
    }
    write(arrow, markerX, markers[index]!, kind);
    rows.push(
      { key: `label-${index}`, step: index, cells: label },
      { key: `arrow-${index}`, step: index, cells: arrow },
    );
  });
  rows.push({ key: "bottom", cells: lifelines() });
  return {
    participants,
    steps: [...steps],
    backed: steps.filter((step) => step.evidence.kind !== "missing").length,
    rows,
    width,
  };
};

export const sequenceToText = (sequence: FlowSequence): string =>
  sequence.rows
    .map((row) =>
      row.cells
        .map((cell) => cell.char)
        .join("")
        .trimEnd(),
    )
    .join("\n");
