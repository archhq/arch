import type { z } from "zod";

export const addDuplicateIssues = (
  ctx: z.RefinementCtx,
  values: readonly string[],
  path: PropertyKey[],
  label: string,
  suffix: PropertyKey[] = [],
): void => {
  values.forEach((value, index) => {
    if (values.indexOf(value) === index) return;
    ctx.addIssue({
      code: "custom",
      path: [...path, index, ...suffix],
      message: `duplicate ${label} "${value}"`,
    });
  });
};
