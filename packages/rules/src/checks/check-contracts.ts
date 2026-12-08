import type { Spec, Violation } from "@arch/schema";

export const CONTRACTS_RULE = "contracts";

const contractViolation = (
  id: string,
  message: string,
  why: string,
  paths: string[],
): Violation => ({
  id: `${CONTRACTS_RULE}:${id}`,
  rule: CONTRACTS_RULE,
  kind: "contracts",
  severity: "warning",
  message,
  why,
  evidence: paths.map((path) => ({ kind: "spec", path })),
});

type Use = { module: string; contract: string; path: string };

const usesOf = (spec: Spec, side: "provides" | "consumes"): Use[] =>
  Object.entries(spec.modules).flatMap(([module, declared]) =>
    declared[side].map((contract, index) => ({
      module,
      contract,
      path: `modules.${module}.${side}[${index}]`,
    })),
  );

export const checkContracts = (spec: Spec): Violation[] => {
  const provided = usesOf(spec, "provides");
  const consumed = usesOf(spec, "consumes");
  const providers = new Set(provided.map((use) => use.contract));
  const consumers = new Set(consumed.map((use) => use.contract));
  const orphans = consumed
    .filter((use) => !providers.has(use.contract))
    .map((use) =>
      contractViolation(
        `${use.module}:${use.contract}:no-provider`,
        `${use.module} consumes ${use.contract}, but no module provides it`,
        "a consumed contract needs a module that provides it",
        [use.path],
      ),
    );
  const unused = provided
    .filter((use) => !consumers.has(use.contract))
    .map((use) =>
      contractViolation(
        `${use.module}:${use.contract}:unused`,
        `${use.module} provides ${use.contract}, but no module consumes it`,
        "a provided contract that nobody consumes is dead weight or a missing consumes entry",
        [use.path],
      ),
    );
  return [...orphans, ...unused];
};
