import { z } from "zod";

export const GateCheckId = z.enum(["agent", "files", "scan", "rules", "regressions", "commands"]);
export type GateCheckId = z.infer<typeof GateCheckId>;

export const GateCheck = z.strictObject({
  id: GateCheckId,
  name: z.string().min(1),
  ok: z.boolean(),
  summary: z.string(),
  details: z.array(z.string()).default([]),
});
export type GateCheck = z.infer<typeof GateCheck>;

/** What the gates after a task found: one check per gate, and the text the fix role gets when one failed. */
export const GateResult = z.strictObject({
  passed: z.boolean(),
  checks: z.array(GateCheck),
  feedback: z.string(),
});
export type GateResult = z.infer<typeof GateResult>;
