import { formatIssues } from "@arch/schema";
import type { z } from "zod";
import type { ToolReply } from "./define-tool.ts";

export const rejectInput = (toolName: string, error: z.ZodError): ToolReply => ({
  text: `${toolName} input rejected. Fix these fields and call ${toolName} again:\n- ${formatIssues(error).join("\n- ")}`,
  isError: true,
});
