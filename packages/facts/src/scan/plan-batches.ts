import type { FileMapping } from "@arch/schema";
import type { SourceFile } from "../files/read-source-files.ts";

export const MAX_BATCH_FILES = 20;
export const MAX_BATCH_CHARS = 60_000;
export const UNMAPPED_GROUP = "(unmapped)";

export type ScanBatch = { id: number; group: string; files: SourceFile[] };

const groupFiles = (
  files: readonly SourceFile[],
  mapping: FileMapping,
): Map<string, SourceFile[]> => {
  const groups = new Map<string, SourceFile[]>();
  const sorted = [...files].sort((left, right) => left.path.localeCompare(right.path));
  for (const file of sorted) {
    const group = mapping.moduleOf[file.path] ?? UNMAPPED_GROUP;
    groups.set(group, [...(groups.get(group) ?? []), file]);
  }
  return groups;
};

const isFull = (chunk: readonly SourceFile[], next: SourceFile): boolean => {
  if (chunk.length === 0) return false;
  const chars = chunk.reduce((total, file) => total + file.content.length, 0);
  return chunk.length >= MAX_BATCH_FILES || chars + next.content.length > MAX_BATCH_CHARS;
};

const chunkFiles = (files: readonly SourceFile[]): SourceFile[][] =>
  files.reduce<SourceFile[][]>((chunks, file) => {
    const last = chunks.at(-1);
    if (last && !isFull(last, file)) last.push(file);
    else chunks.push([file]);
    return chunks;
  }, []);

export const planBatches = (files: readonly SourceFile[], mapping: FileMapping): ScanBatch[] => {
  const groups = [...groupFiles(files, mapping)].sort(([left], [right]) =>
    left.localeCompare(right),
  );
  return groups
    .flatMap(([group, groupFiles]) =>
      chunkFiles(groupFiles).map((chunk) => ({ group, files: chunk })),
    )
    .map((batch, index) => ({ id: index + 1, ...batch }));
};
