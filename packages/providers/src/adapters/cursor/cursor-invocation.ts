import type { AgentTask, ProviderProfile } from "@arch/schema";

export const CURSOR_TESTED = { min: "2026.10.0", max: "2026.12.999" };

export const buildCursorInvocation = (
  profile: Pick<ProviderProfile, "command" | "model">,
  task: AgentTask,
) => {
  const args = [
    "-p",
    ...(task.access === "write" ? [] : ["--mode", "ask"]),
    "--output-format",
    "stream-json",
    "--trust",
    "--sandbox",
    "enabled",
    "--workspace",
    task.cwd,
  ];
  const model = task.model ?? profile.model;
  if (model) args.push("--model", model);
  const prompt = task.systemPrompt ? `${task.systemPrompt}\n\n---\n\n${task.prompt}` : task.prompt;
  return { command: profile.command, args, stdin: prompt };
};
