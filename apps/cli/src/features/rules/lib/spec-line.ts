type Segment = { key: string } | { index: number };

const SEGMENT = /([^.[\]]+)|\[(\d+)\]/g;
const KEY_LINE = (key: string) => new RegExp(`^\\s*["']?${key.replace(/[$]/g, "\\$&")}["']?\\s*:`);
const ELEMENT_LINE = /^\s*(?!\/\/)\S/;

export const parseSpecPath = (path: string): Segment[] =>
  [...path.matchAll(SEGMENT)].map((match) =>
    match[2] === undefined ? { key: match[1]! } : { index: Number(match[2]) },
  );

const indentOf = (line: string): number => line.length - line.trimStart().length;

const findKey = (lines: readonly string[], from: number, key: string): number => {
  const pattern = KEY_LINE(key);
  for (let index = from; index < lines.length; index++)
    if (pattern.test(lines[index]!)) return index;
  return -1;
};

const findElement = (lines: readonly string[], from: number, index: number): number => {
  const parent = indentOf(lines[from]!);
  const inline = lines[from]!.includes("[") && lines[from]!.trimEnd().endsWith("]");
  if (inline) return from;
  let indent: number | undefined;
  let seen = -1;
  for (let at = from + 1; at < lines.length; at++) {
    const line = lines[at]!;
    if (!ELEMENT_LINE.test(line)) continue;
    const current = indentOf(line);
    if (current <= parent) return -1;
    indent ??= current;
    if (current !== indent) continue;
    seen++;
    if (seen === index) return at;
  }
  return -1;
};

export const specLine = (source: string, path: string): number => {
  const lines = source.split(/\r?\n/);
  let at = 0;
  let found = 0;
  for (const segment of parseSpecPath(path)) {
    const next =
      "key" in segment ? findKey(lines, at, segment.key) : findElement(lines, at, segment.index);
    if (next === -1) break;
    at = next;
    found = next;
  }
  return found + 1;
};
