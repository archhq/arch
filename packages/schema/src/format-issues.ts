import type { z } from "zod";

export const formatIssuePath = (path: readonly PropertyKey[]): string =>
  path.reduce<string>((text, segment) => {
    if (typeof segment === "number") return `${text}[${segment}]`;
    const key = String(segment);
    return text === "" ? key : `${text}.${key}`;
  }, "");

export const formatIssues = (error: z.ZodError): string[] =>
  error.issues.map((issue) => {
    const path = formatIssuePath(issue.path);
    return path === "" ? issue.message : `${path}: ${issue.message}`;
  });
