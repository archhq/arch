import { type Cases, type PatchOp, match } from "@arch/schema";

const list = (names: readonly string[]): string => (names.length === 0 ? "none" : names.join(", "));

const DESCRIBE: Cases<"op", PatchOp, string> = {
  addModule: (op) => `add module ${op.name} in ${op.layer} at ${op.path}`,
  removeModule: (op) => `remove module ${op.name}`,
  moveModule: (op) => `move module ${op.name} to ${op.layer}`,
  renameModule: (op) => `rename module ${op.name} to ${op.newName}`,
  setPath: (op) => `set the path of ${op.name} to ${op.path}`,
  addContract: (op) => `add contract ${op.name} (${list([...op.methods, ...op.events])})`,
  updateContract: (op) =>
    `change contract ${op.name}: ${["owner", "methods", "events", "schema"].filter((field) => op[field as keyof typeof op] !== undefined).join(", ")}`,
  removeContract: (op) => `remove contract ${op.name}`,
  setDeps: (op) =>
    `set ${(["deps", "provides", "consumes"] as const)
      .filter((field) => op[field] !== undefined)
      .map((field) => `${field} of ${op.module} to ${list(op[field]!)}`)
      .join("; ")}`,
  addFlow: (op) => `add flow ${op.name} with ${op.steps.length} steps`,
  updateFlow: (op) => `change flow ${op.name} to ${op.steps.length} steps`,
  removeFlow: (op) => `remove flow ${op.name}`,
  addRule: (op) => `add rule ${op.rule.id}${op.rule.why ? `: ${op.rule.why}` : ""}`,
  removeRule: (op) => `remove rule ${op.id}`,
  setInfra: (op) => `set infra node ${op.name}`,
  removeInfra: (op) => `remove infra node ${op.name}`,
};

export const describeOp = (op: PatchOp): string => match(op, "op", DESCRIBE);
