import type { Patch, PatchOp } from "@arch/schema";

const nameOf = (op: PatchOp): string | undefined =>
  "module" in op ? op.module : "name" in op ? op.name : undefined;

/** The index of the first patch op of one of these kinds that is about the name, or null when the spec was edited by hand. */
export const patchOpIndex = (
  patch: Patch | undefined,
  kinds: readonly PatchOp["op"][],
  names: readonly (string | null | undefined)[],
): number | null => {
  if (!patch) return null;
  const index = patch.ops.findIndex(
    (op) => kinds.includes(op.op) && names.some((name) => name != null && nameOf(op) === name),
  );
  return index === -1 ? null : index;
};
