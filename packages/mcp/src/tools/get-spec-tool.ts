import { z } from "zod";
import { defineTool } from "./define-tool.ts";

export const getSpecTool = defineTool({
  name: "get_spec",
  description:
    "Get the architecture spec as JSON: layers, modules with their paths, contracts, flows, infra and rules. Call it first; every answer you give is checked against it.",
  input: z.strictObject({}),
  isReadOnly: true,
});
