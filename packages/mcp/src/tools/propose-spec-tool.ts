import { Spec } from "@arch/schema";
import { z } from "zod";
import { defineTool } from "./define-tool.ts";

export const MAX_RATIONALE_LENGTH = 2000;

export const ProposeSpecInput = z.strictObject({
  spec: Spec,
  rationale: z.string().max(MAX_RATIONALE_LENGTH).optional(),
});
export type ProposeSpecInput = z.infer<typeof ProposeSpecInput>;

export const proposeSpecTool = defineTool({
  name: "propose_spec",
  description:
    "Submit a draft of the whole architecture spec (layers, modules, contracts, flows, infra, rules). arch validates it and answers with what to fix; call it again with the fixed spec until it is accepted.",
  input: ProposeSpecInput,
  isReadOnly: false,
});
