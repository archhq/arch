import { Spec, formatIssuePath } from "@arch/schema";
import { type SpecResult } from "../spec-result.ts";
import { checkSpecReferences } from "./check-references.ts";

export const parseSpec = (value: unknown): SpecResult => {
  const parsed = Spec.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: formatIssuePath(issue.path),
        message: issue.message,
      })),
    };
  }
  const issues = checkSpecReferences(parsed.data);
  return issues.length === 0 ? { ok: true, spec: parsed.data } : { ok: false, issues };
};
