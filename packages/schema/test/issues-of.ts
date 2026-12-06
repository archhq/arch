import type { z } from "zod";
import { formatIssues } from "../src/index.ts";

export const issuesOf = (schema: z.ZodType, input: unknown): string[] => {
  const result = schema.safeParse(input);
  return result.success ? [] : formatIssues(result.error);
};
