const isBlank = (line: string): boolean => line.trim() === "";

/** Marks which lines of `after` are kept from `before`, by a longest common subsequence of lines. */
const keptLines = (before: readonly string[], after: readonly string[]): boolean[] => {
  const rows = before.length + 1;
  const cols = after.length + 1;
  const table = new Uint32Array(rows * cols);
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      table[i * cols + j] =
        before[i] === after[j]
          ? table[(i + 1) * cols + j + 1]! + 1
          : Math.max(table[(i + 1) * cols + j]!, table[i * cols + j + 1]!);
    }
  }
  const kept = after.map(() => false);
  for (let i = 0, j = 0; i < before.length && j < after.length;) {
    if (before[i] === after[j]) {
      kept[j] = true;
      i++;
      j++;
    } else if (table[(i + 1) * cols + j]! >= table[i * cols + j + 1]!) i++;
    else j++;
  }
  return kept;
};

/**
 * recast puts blank lines around the multi-line properties of an object it reprints, and drops the
 * final newline. Removes the blank lines the user did not write, and keeps the file's final newline.
 */
export const tidyReprint = (original: string, printed: string): string => {
  const before = original.split("\n");
  const after = printed.split("\n");
  const kept = keptLines(before, after);
  const lines = after.filter((line, index) => kept[index] || !isBlank(line));
  const text = lines.join("\n").replace(/\n+$/, "");
  return original.endsWith("\n") ? `${text}\n` : text;
};
