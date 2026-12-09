import { isDeepStrictEqual } from "node:util";
import type {
  ArchConfig,
  Evidence,
  Facts,
  Impact,
  ImpactFile,
  Spec,
  Violation,
} from "@arch/schema";
import { checkRules } from "../check-rules.ts";

export type ImpactInput = {
  before: Spec;
  after: Spec;
  facts?: Facts;
  unmapped: ArchConfig["unmapped"];
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

const evidenceKey = (evidence: Evidence): string =>
  evidence.kind === "edge"
    ? `${evidence.file}:${evidence.line}`
    : evidence.kind === "file"
      ? evidence.file
      : `spec:${evidence.path}`;

/** Compares violations by what they are about, not by id, so renaming a module does not count as a change. */
export const violationKey = (violation: Violation): string =>
  `${violation.rule}|${violation.evidence.map(evidenceKey).sort().join(",")}`;

const renamesOf = (before: Spec, after: Spec): { from: string; to: string }[] => {
  const added = Object.keys(after.modules).filter((name) => !Object.hasOwn(before.modules, name));
  return Object.keys(before.modules)
    .filter((name) => !Object.hasOwn(after.modules, name))
    .flatMap((from) => {
      const old = before.modules[from]!;
      const to = added.find((name) => after.modules[name]!.path === old.path);
      return to ? [{ from, to }] : [];
    });
};

const moduleChanges = (before: Spec, after: Spec): Impact["modules"] => {
  const renamed = renamesOf(before, after);
  const renamedFrom = new Set(renamed.map((entry) => entry.from));
  const renamedTo = new Map(renamed.map((entry) => [entry.to, entry.from]));
  const oldName = (name: string): string => renamedTo.get(name) ?? name;
  const kept = Object.keys(after.modules).filter((name) =>
    Object.hasOwn(before.modules, oldName(name)),
  );
  return {
    added: Object.keys(after.modules)
      .filter((name) => !kept.includes(name))
      .sort(),
    removed: Object.keys(before.modules)
      .filter((name) => !Object.hasOwn(after.modules, name) && !renamedFrom.has(name))
      .sort(),
    renamed,
    moved: kept
      .filter((name) => before.modules[oldName(name)]!.layer !== after.modules[name]!.layer)
      .sort()
      .map((name) => ({
        name,
        from: before.modules[oldName(name)]!.layer,
        to: after.modules[name]!.layer,
      })),
    depsChanged: kept
      .filter((name) => {
        const was = before.modules[oldName(name)]!;
        const now = after.modules[name]!;
        const deps = (names: string[]) => names.map((dep) => renamedTo.get(dep) ?? dep).sort();
        return (
          !isDeepStrictEqual(deps(now.deps), [...was.deps].sort()) ||
          !isDeepStrictEqual([...now.provides].sort(), [...was.provides].sort()) ||
          !isDeepStrictEqual([...now.consumes].sort(), [...was.consumes].sort())
        );
      })
      .sort(),
  };
};

const remapReason = (from: string | undefined, to: string | undefined): string => {
  if (from === undefined) return `now belongs to ${to}`;
  if (to === undefined)
    return `no longer belongs to a module (it was in ${from}); move it under a module path`;
  return `moves from ${from} to ${to}`;
};

const filesToChange = (
  beforeFiles: Record<string, string>,
  afterFiles: Record<string, string>,
  renamed: Impact["modules"]["renamed"],
  added: readonly Violation[],
  before: readonly Violation[],
): ImpactFile[] => {
  const known = new Set(
    before.flatMap((violation) =>
      violation.evidence.map((evidence) => `${violation.rule}|${evidenceKey(evidence)}`),
    ),
  );
  const renames = new Map(renamed.map((entry) => [entry.from, entry.to]));
  const files = new Map<string, ImpactFile>();
  const note = (file: string, reason: string, from?: string, to?: string) => {
    const entry = files.get(file) ?? {
      file,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      reasons: [],
    };
    if (!entry.reasons.includes(reason)) entry.reasons.push(reason);
    files.set(file, entry);
  };
  for (const file of new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)])) {
    const from = beforeFiles[file];
    const to = afterFiles[file];
    if (from === to || (from !== undefined && renames.has(from) && renames.get(from) === to))
      continue;
    note(file, remapReason(from, to), from, to);
  }
  for (const violation of added.filter((entry) => entry.kind !== "mapping")) {
    for (const evidence of violation.evidence) {
      if (evidence.kind === "spec" || known.has(`${violation.rule}|${evidenceKey(evidence)}`))
        continue;
      note(
        evidence.file,
        `breaks ${violation.rule}: ${violation.message}`,
        afterFiles[evidence.file],
        afterFiles[evidence.file],
      );
    }
  }
  return [...files.values()].sort((a, b) => a.file.localeCompare(b.file));
};

const summaryOf = (impact: Omit<Impact, "summary">): string => {
  const parts = impact.specOnly
    ? ["no facts yet, so no violations or files"]
    : [
        `+${plural(impact.violations.added.length, "violation")}`,
        `${impact.violations.resolved.length} resolved`,
        `${plural(impact.files.length, "file")} to change`,
      ];
  const modules = impact.modules;
  const changedModules = new Set([
    ...modules.added,
    ...modules.removed,
    ...modules.renamed.map((entry) => entry.to),
    ...modules.moved.map((entry) => entry.name),
    ...modules.depsChanged,
  ]);
  return [...parts, `${plural(changedModules.size, "module")} changed`].join(", ");
};

/** What a spec change means on the code as it is: violations added and resolved, files to change, modules touched. */
export const specImpact = ({ before, after, facts, unmapped }: ImpactInput): Impact => {
  const modules = moduleChanges(before, after);
  if (!facts) {
    const impact = {
      specOnly: true,
      violations: { added: [], resolved: [], kept: 0 },
      files: [],
      modules,
    };
    return { ...impact, summary: summaryOf(impact) };
  }
  const was = checkRules({ spec: before, facts, unmapped });
  const now = checkRules({ spec: after, facts, unmapped });
  const wasKeys = new Set(was.violations.map(violationKey));
  const nowKeys = new Set(now.violations.map(violationKey));
  const added = now.violations.filter((violation) => !wasKeys.has(violationKey(violation)));
  const impact = {
    specOnly: false,
    violations: {
      added,
      resolved: was.violations.filter((violation) => !nowKeys.has(violationKey(violation))),
      kept: now.violations.length - added.length,
    },
    files: filesToChange(
      was.files.moduleOf,
      now.files.moduleOf,
      modules.renamed,
      added,
      was.violations,
    ),
    modules,
  };
  return { ...impact, summary: summaryOf(impact) };
};
