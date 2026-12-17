import type { Spec } from "@arch/schema";
import { type SpecResult, formatSpecIssue, loadSpec } from "@arch/spec";
import type { ToolHandlers } from "./registry.ts";

const invalidSpecReply = (result: Extract<SpecResult, { ok: false }>) => ({
  text: `The spec is invalid. Report it to the user instead of guessing:\n- ${result.issues.map(formatSpecIssue).join("\n- ")}`,
  isError: true,
});

const specReply = (spec: Spec) => ({ text: JSON.stringify(spec, null, 2) });

export const createSpecHandlers = (specPath: string): Pick<ToolHandlers, "get_spec"> => ({
  get_spec: async () => {
    const result = await loadSpec(specPath);
    return result.ok ? specReply(result.spec) : invalidSpecReply(result);
  },
});

export const createFixedSpecHandlers = (spec: Spec): Pick<ToolHandlers, "get_spec"> => ({
  get_spec: async () => specReply(spec),
});
