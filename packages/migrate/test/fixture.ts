import { type Facts, Patch, type PatchInput, Spec } from "@arch/schema";
import { applyPatch } from "@arch/spec";
import { specImpact } from "@arch/rules";
import {
  discordPokerRepo,
  discordPokerSpec,
  importEdgesOf,
  withDeliberateViolation,
} from "@arch/testkit";
import { diffToOperations } from "../src/index.ts";

const HASH = `sha256:${"0".repeat(64)}`;
const sources = Object.entries(withDeliberateViolation(discordPokerRepo)).filter(([path]) =>
  path.startsWith("src/"),
);

export const pokerFacts: Facts = {
  version: 1,
  files: Object.fromEntries(sources.map(([path]) => [path, { hash: HASH }])),
  edges: sources.flatMap(([path, content]) =>
    importEdgesOf(path, content).map((edge) => ({ from: path, ...edge })),
  ),
};

export const poker = Spec.parse(discordPokerSpec);

export const changeOf = (ops: PatchInput["ops"], withFacts = true) => {
  const patch = Patch.parse({ rationale: "test", ops });
  const applied = applyPatch(poker, patch);
  if (!applied.ok) throw new Error(JSON.stringify(applied.issues));
  const facts = withFacts ? pokerFacts : undefined;
  const impact = specImpact({
    before: poker,
    after: applied.spec,
    ...(facts ? { facts } : {}),
    unmapped: "warn",
  });
  return {
    patch,
    before: poker,
    after: applied.spec,
    impact,
    ...(facts ? { facts } : {}),
    operations: diffToOperations({
      before: poker,
      after: applied.spec,
      impact,
      patch,
      ...(facts ? { facts } : {}),
    }),
  };
};
