import type { Evidence } from "@arch/schema";

export const describeEvidence = (evidence: Evidence): string => {
  switch (evidence.kind) {
    case "edge":
      return `${evidence.file}:${evidence.line}  ${evidence.text.trim()}`;
    case "file":
      return evidence.file;
    case "spec":
      return `arch/spec.js ${evidence.path}`;
  }
};
