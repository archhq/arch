import { posix } from "node:path";
import type { Facts } from "@arch/schema";

export const TREE_DEPTH = 3;
const INDENT = "  ";
const ROOT_FOLDER = ".";

export const folderOf = (path: string, depth: number = TREE_DEPTH): string => {
  const parts = posix
    .dirname(path)
    .split("/")
    .filter((part) => part !== ".");
  return parts.length === 0 ? ROOT_FOLDER : parts.slice(0, depth).join("/");
};

const ancestors = (folder: string): string[] => {
  const parts = folder.split("/");
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
};

export const summarizeTree = (paths: readonly string[], depth: number = TREE_DEPTH): string[] => {
  const counts = new Map<string, number>();
  for (const path of paths) {
    const folder = folderOf(path, depth);
    const chain = folder === ROOT_FOLDER ? [ROOT_FOLDER] : ancestors(folder);
    for (const name of chain) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([folder, count]) => {
      const level = folder === ROOT_FOLDER ? 0 : folder.split("/").length - 1;
      return `${INDENT.repeat(level)}${posix.basename(folder)}/ (${count} files)`;
    });
};

export const summarizeFolderDependencies = (facts: Facts, depth: number = TREE_DEPTH): string[] => {
  const counts = new Map<string, number>();
  for (const edge of facts.edges) {
    const from = folderOf(edge.from, depth);
    const to = edge.to.startsWith("external:") ? edge.to : folderOf(edge.to, depth);
    if (from === to) continue;
    const key = `${from} → ${to}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([pair, count]) => `${pair} (${count} edge${count === 1 ? "" : "s"})`);
};
