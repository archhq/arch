import type { FactEdge } from "@arch/schema";

export const EXTERNAL_PREFIX = "external:";
const MAX_QUOTED_CHARS = 120;

export type EvidenceContext = {
  lines: readonly string[];
  knownFiles: ReadonlySet<string>;
};

export const normalizeWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();

export const splitLines = (content: string): string[] => content.split(/\r?\n/);

const quote = (text: string): string => {
  const normalized = normalizeWhitespace(text);
  return normalized.length > MAX_QUOTED_CHARS
    ? `${normalized.slice(0, MAX_QUOTED_CHARS)}…`
    : normalized;
};

const targetProblem = (edge: FactEdge, knownFiles: ReadonlySet<string>): string | undefined => {
  if (edge.to.startsWith(EXTERNAL_PREFIX)) {
    return edge.to.length > EXTERNAL_PREFIX.length
      ? undefined
      : "name the external target, like external:express";
  }
  if (edge.to === edge.from) return "an edge cannot point at its own file";
  if (knownFiles.has(edge.to)) return undefined;
  return `"${edge.to}" is not a file in this repository; use a repository path or external:<name>`;
};

export const verifyEdge = (edge: FactEdge, context: EvidenceContext): string | undefined => {
  const actual = context.lines[edge.line - 1];
  if (actual === undefined) {
    return `line ${edge.line} is past the end of the file (${context.lines.length} lines)`;
  }
  if (normalizeWhitespace(actual) !== normalizeWhitespace(edge.text)) {
    return `line ${edge.line} reads \`${quote(actual)}\`, not the text you sent`;
  }
  return targetProblem(edge, context.knownFiles);
};
