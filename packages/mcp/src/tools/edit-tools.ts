import { Name, Patch } from "@arch/schema";
import { z } from "zod";
import { defineTool } from "./define-tool.ts";

export const MAX_QUESTION_OPTIONS = 6;

export const GetFactsInput = z.strictObject({ module: Name.optional() });
export type GetFactsInput = z.infer<typeof GetFactsInput>;

export const CheckRulesInput = z.strictObject({ patch: Patch.optional() });
export type CheckRulesInput = z.infer<typeof CheckRulesInput>;

export const AskUserInput = z.strictObject({
  question: z.string().min(1).max(500),
  options: z.array(z.string().min(1).max(120)).max(MAX_QUESTION_OPTIONS).optional(),
});
export type AskUserInput = z.infer<typeof AskUserInput>;

export const getFactsTool = defineTool({
  name: "get_facts",
  description:
    "Read what the code really does: the dependencies between modules found by the last scan, with evidence lines, and the files that belong to no module. Pass a module name to see all of its evidence.",
  input: GetFactsInput,
  isReadOnly: true,
});

export const checkRulesTool = defineTool({
  name: "check_rules",
  description:
    "Without a patch: list the current violations. With a patch: try it on the current code without changing anything, and see the violations it adds and resolves, the files to change and the modules it touches.",
  input: CheckRulesInput,
  isReadOnly: true,
});

export const proposeSpecPatchTool = defineTool({
  name: "propose_spec_patch",
  description:
    "Submit your change to arch/spec.js as a patch: a rationale and ops applied in order. arch checks it and answers what to fix; call it again with the fixed patch until it is accepted. Send empty ops with a rationale only when the spec already declares everything and just the code has to change.",
  input: Patch,
  isReadOnly: false,
});

export const askUserTool = defineTool({
  name: "ask_user",
  description:
    "Ask the user one short question when the request is ambiguous and the answer changes the patch. Offer options when there are a few clear choices. Ask at most 3 questions.",
  input: AskUserInput,
  isReadOnly: true,
});
