import type { Facts } from "@arch/schema";
import type { SourceFile } from "../files/read-source-files.ts";

export type Freshness = { changed: string[]; added: string[]; deleted: string[]; isStale: boolean };

export const checkFreshness = (facts: Facts, sources: readonly SourceFile[]): Freshness => {
  const current = new Map(sources.map((file) => [file.path, file.hash]));
  const changed = sources
    .filter((file) => file.path in facts.files && facts.files[file.path]!.hash !== file.hash)
    .map((file) => file.path);
  const added = sources.filter((file) => !(file.path in facts.files)).map((file) => file.path);
  const deleted = Object.keys(facts.files).filter((path) => !current.has(path));
  const isStale = changed.length + added.length + deleted.length > 0;
  return { changed: changed.sort(), added: added.sort(), deleted: deleted.sort(), isStale };
};
