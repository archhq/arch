import type { Spec } from "@arch/schema";

export type SpecIssue = { path: string; message: string };

export type SpecResult = { ok: true; spec: Spec } | { ok: false; issues: SpecIssue[] };

export const specFailure = (message: string, path = ""): SpecResult => ({
  ok: false,
  issues: [{ path, message }],
});

export const formatSpecIssue = (issue: SpecIssue): string =>
  issue.path === "" ? issue.message : `${issue.path}: ${issue.message}`;
