import { type Cases, type Evidence, match } from "@arch/schema";

const DESCRIPTIONS: Cases<"kind", Evidence, string> = {
  edge: (evidence) => `${evidence.file}:${evidence.line}  ${evidence.text.trim()}`,
  file: (evidence) => evidence.file,
  spec: (evidence) => `arch/spec.js ${evidence.path}`,
};

export const describeEvidence = (evidence: Evidence): string =>
  match(evidence, "kind", DESCRIPTIONS);
