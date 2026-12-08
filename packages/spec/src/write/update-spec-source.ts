import { isDeepStrictEqual } from "node:util";
import type { Spec } from "@arch/schema";
import { generateCode, parseModule } from "magicast";
import { formatDataSource } from "./format-spec-source.ts";
import { tidyReprint } from "./tidy-reprint.ts";

export type SpecSourceUpdate =
  | { mode: "edited"; source: string }
  | { mode: "regenerated"; source: string; warning: string };

type Node = Record<string, unknown>;
type Proxied = Record<string, unknown> & { $type?: string; $args?: unknown[] };

export const REGENERATED_WARNING =
  "arch/spec.js was rewritten from scratch, so its comments were lost";

const EMPTY_DEFAULTS = new Set([
  "deps",
  "provides",
  "consumes",
  "hosts",
  "usedBy",
  "methods",
  "events",
]);

const isObject = (value: unknown): value is Node =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Drops the fields a spec fills in by default, so new entries read like hand-written ones. */
const compact = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(compact);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, inner]) =>
          inner !== undefined &&
          !(EMPTY_DEFAULTS.has(key) && Array.isArray(inner) && inner.length === 0),
      )
      .map(([key, inner]) => [key, compact(inner)]),
  );
};

const idOf = (value: unknown): unknown => (isObject(value) ? value.id : undefined);
const hasIds = (items: readonly unknown[]): boolean =>
  items.every((item) => typeof idOf(item) === "string");

/** Edits a list of objects with ids (rules) element by element, so untouched elements keep their comments. */
const syncById = (
  proxy: unknown[],
  before: readonly unknown[],
  after: readonly unknown[],
): boolean => {
  const current = [...before];
  const wanted = new Set(after.map(idOf));
  for (let index = current.length - 1; index >= 0; index--) {
    if (wanted.has(idOf(current[index]))) continue;
    proxy.splice(index, 1);
    current.splice(index, 1);
  }
  for (const [index, item] of after.entries()) {
    if (idOf(current[index]) === idOf(item)) {
      syncValue(proxy as unknown as Proxied, String(index), current[index], item);
      continue;
    }
    if (current.some((other) => idOf(other) === idOf(item))) return false;
    proxy.splice(index, 0, compact(item));
    current.splice(index, 0, item);
  }
  return true;
};

const syncValue = (proxy: Proxied, key: string, before: unknown, after: unknown): void => {
  if (isDeepStrictEqual(before, after)) return;
  const child = proxy[key];
  if (isObject(before) && isObject(after) && (child as Proxied | undefined)?.$type === "object") {
    syncObject(child as Proxied, before, after);
    return;
  }
  if (
    Array.isArray(before) &&
    Array.isArray(after) &&
    Array.isArray(child) &&
    hasIds(before) &&
    hasIds(after)
  ) {
    if (syncById(child, before, after)) return;
  }
  proxy[key] = compact(after);
};

const syncObject = (proxy: Proxied, before: Node, after: Node): void => {
  for (const key of Object.keys(before)) if (!Object.hasOwn(after, key)) delete proxy[key];
  for (const [key, value] of Object.entries(after)) {
    if (value === undefined) continue;
    if (Object.hasOwn(before, key)) syncValue(proxy, key, before[key], value);
    else proxy[key] = compact(value);
  }
};

export const regenerateSpecSource = (after: Spec): SpecSourceUpdate => ({
  mode: "regenerated",
  source: formatDataSource(compact(after)),
  warning: REGENERATED_WARNING,
});

/**
 * Applies the difference between `before` (what `source` evaluates to) and `after` to the source,
 * keeping comments and formatting of everything that did not change.
 */
export const updateSpecSource = (source: string, before: Spec, after: Spec): SpecSourceUpdate => {
  try {
    const module = parseModule(source);
    const target = specObjectOf(module);
    if (!target) return regenerateSpecSource(after);
    syncObject(target, before as unknown as Node, after as unknown as Node);
    return { mode: "edited", source: tidyReprint(source, generateCode(module).code) };
  } catch {
    return regenerateSpecSource(after);
  }
};

const specObjectOf = (module: ReturnType<typeof parseModule>): Proxied | undefined => {
  const exported = (module.exports as Proxied).default as Proxied | undefined;
  if (exported?.$type === "object") return exported;
  const first = exported?.$type === "function-call" ? exported.$args?.[0] : undefined;
  return (first as Proxied | undefined)?.$type === "object" ? (first as Proxied) : undefined;
};
