import { z } from "zod";
import { Name, RepoPath } from "./names.ts";
import { Violation } from "./violation.ts";

export const ImpactFile = z.strictObject({
  file: RepoPath,
  from: Name.optional(),
  to: Name.optional(),
  reasons: z.array(z.string()).min(1),
});
export type ImpactFile = z.infer<typeof ImpactFile>;

export const Impact = z.strictObject({
  specOnly: z.boolean(),
  violations: z.strictObject({
    added: z.array(Violation),
    resolved: z.array(Violation),
    kept: z.number().int().min(0),
  }),
  files: z.array(ImpactFile),
  modules: z.strictObject({
    added: z.array(Name),
    removed: z.array(Name),
    renamed: z.array(z.strictObject({ from: Name, to: Name })),
    moved: z.array(z.strictObject({ name: Name, from: Name, to: Name })),
    depsChanged: z.array(Name),
  }),
  summary: z.string(),
});
export type Impact = z.infer<typeof Impact>;
