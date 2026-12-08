import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Sha256 } from "@arch/schema";

export const MAX_SOURCE_BYTES = 512 * 1024;
const BINARY_PROBE_BYTES = 8000;

export type SourceFile = { path: string; content: string; hash: Sha256 };
export type SkippedFile = { path: string; reason: string };
export type SourceFiles = { files: SourceFile[]; skipped: SkippedFile[] };

export const hashContent = (bytes: Uint8Array | string): Sha256 =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

const isBinary = (bytes: Buffer): boolean => bytes.subarray(0, BINARY_PROBE_BYTES).includes(0);

const readSource = (root: string, path: string): SourceFile | SkippedFile => {
  const absolute = join(root, path);
  try {
    if (statSync(absolute).size > MAX_SOURCE_BYTES) {
      return { path, reason: `larger than ${MAX_SOURCE_BYTES / 1024} KB` };
    }
    const bytes = readFileSync(absolute);
    if (isBinary(bytes)) return { path, reason: "binary" };
    return { path, content: bytes.toString("utf8"), hash: hashContent(bytes) };
  } catch (error) {
    return { path, reason: `unreadable: ${(error as NodeJS.ErrnoException).code ?? "error"}` };
  }
};

export const readSourceFiles = (root: string, paths: readonly string[]): SourceFiles => {
  const files: SourceFile[] = [];
  const skipped: SkippedFile[] = [];
  for (const path of paths) {
    const read = readSource(root, path);
    if ("content" in read) files.push(read);
    else skipped.push(read);
  }
  return { files, skipped };
};
