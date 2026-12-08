import { matchesGlob } from "node:path";
import type { FileMapping, MappingOverlap, Spec } from "@arch/schema";

const GLOB_CHARACTERS = /[*?[\]{}]/;

export const isGlobPath = (path: string): boolean => GLOB_CHARACTERS.test(path);

const trimSlashes = (path: string): string => path.replace(/^\.\//, "").replace(/\/+$/, "");

export const matchesModulePath = (file: string, modulePath: string): boolean => {
  const pattern = trimSlashes(modulePath);
  if (isGlobPath(pattern)) return matchesGlob(file, pattern);
  return pattern === "" || file === pattern || file.startsWith(`${pattern}/`);
};

export const modulesOfFile = (spec: Spec, file: string): string[] =>
  Object.entries(spec.modules)
    .filter(([, module]) => matchesModulePath(file, module.path))
    .map(([name]) => name);

export const mapFiles = (spec: Spec | undefined, files: readonly string[]): FileMapping => {
  const moduleOf: Record<string, string> = {};
  const unmapped: string[] = [];
  const overlaps: MappingOverlap[] = [];
  for (const file of [...files].sort()) {
    const modules = spec ? modulesOfFile(spec, file) : [];
    const [only] = modules;
    if (modules.length > 1) overlaps.push({ file, modules });
    else if (only === undefined) unmapped.push(file);
    else moduleOf[file] = only;
  }
  return { moduleOf, unmapped, overlaps };
};
