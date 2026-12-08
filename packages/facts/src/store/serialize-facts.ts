import type { FactEdge, Facts } from "@arch/schema";

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

export const compareEdges = (left: FactEdge, right: FactEdge): number =>
  compareText(left.from, right.from) ||
  left.line - right.line ||
  compareText(left.kind, right.kind) ||
  compareText(left.to, right.to) ||
  compareText(left.text, right.text) ||
  compareText(left.symbols.join("\n"), right.symbols.join("\n"));

const canonicalEdge = (edge: FactEdge): FactEdge => ({
  from: edge.from,
  line: edge.line,
  kind: edge.kind,
  to: edge.to,
  symbols: [...new Set(edge.symbols)].sort(compareText),
  text: edge.text,
});

const uniqueEdges = (edges: readonly FactEdge[]): FactEdge[] => {
  const byKey = new Map(edges.map(canonicalEdge).map((edge) => [JSON.stringify(edge), edge]));
  return [...byKey.values()].sort(compareEdges);
};

export const canonicalFacts = (facts: Facts): Facts => ({
  version: facts.version,
  ...(facts.scannedWith
    ? { scannedWith: { provider: facts.scannedWith.provider, model: facts.scannedWith.model } }
    : {}),
  files: Object.fromEntries(
    Object.keys(facts.files)
      .sort(compareText)
      .map((path) => [path, { hash: facts.files[path]!.hash }]),
  ),
  edges: uniqueEdges(facts.edges),
});

export const serializeFacts = (facts: Facts): string =>
  `${JSON.stringify(canonicalFacts(facts), null, 2)}\n`;
