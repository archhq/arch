import type { Spec } from "@arch/schema";
import { mapFiles, modulesOfFile } from "../map/map-files.ts";
import { formatSpecIssue } from "../spec-result.ts";
import { parseSpec } from "./parse-spec.ts";

export type DraftCheck =
  | { ok: true; spec: Spec; unmapped: string[] }
  | { ok: false; issues: string[] };

const emptyModules = (spec: Spec, files: readonly string[]): string[] => {
  const used = new Set(files.flatMap((file) => modulesOfFile(spec, file)));
  return Object.entries(spec.modules)
    .filter(([name]) => !used.has(name))
    .map(([name, module]) => `modules.${name}.path: "${module.path}" matches no scanned file`);
};

export const checkDraft = (value: unknown, files: readonly string[]): DraftCheck => {
  const parsed = parseSpec(value);
  if (!parsed.ok) return { ok: false, issues: parsed.issues.map(formatSpecIssue) };
  const mapping = mapFiles(parsed.spec, files);
  const issues = [
    ...emptyModules(parsed.spec, files),
    ...mapping.overlaps.map(
      (overlap) =>
        `${overlap.file} matches the paths of ${overlap.modules.join(" and ")}; make module paths disjoint`,
    ),
  ];
  return issues.length > 0
    ? { ok: false, issues }
    : { ok: true, spec: parsed.spec, unmapped: mapping.unmapped };
};
