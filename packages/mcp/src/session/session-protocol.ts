import { z } from "zod";
import { ToolReply } from "../tools/define-tool.ts";

export const SessionFile = z.object({
  socket: z.string(),
  token: z.string(),
  pid: z.number().int(),
  tools: z.array(z.string()),
});
export type SessionFile = z.infer<typeof SessionFile>;

export const CallRequest = z.object({
  id: z.number().int(),
  token: z.string(),
  tool: z.string(),
  input: z.unknown(),
});
export type CallRequest = z.infer<typeof CallRequest>;

export const CallResponse = z.object({
  id: z.number().int(),
  reply: ToolReply.optional(),
  error: z.string().optional(),
});
export type CallResponse = z.infer<typeof CallResponse>;

export const parseMessage = <S extends z.ZodType>(
  schema: S,
  line: string,
): z.infer<S> | undefined => {
  try {
    const parsed = schema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};
