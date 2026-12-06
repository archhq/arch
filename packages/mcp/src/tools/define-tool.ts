import { z } from "zod";

export const ToolReply = z.object({ text: z.string(), isError: z.boolean().optional() });
export type ToolReply = z.infer<typeof ToolReply>;

export type ToolDefinition<S extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  input: S;
  isReadOnly: boolean;
};

export const defineTool = <S extends z.ZodType>(definition: ToolDefinition<S>): ToolDefinition<S> =>
  definition;
