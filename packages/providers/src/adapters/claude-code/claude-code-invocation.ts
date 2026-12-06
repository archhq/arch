import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { MCP_SERVER_NAME } from "@arch/mcp";
import type { AgentAccess, AgentTask, ProviderProfile } from "@arch/schema";

export const CLAUDE_TESTED = { min: "2.1.0", max: "2.1.999" };

export const GIT_READ_COMMANDS = [
  "git log",
  "git show",
  "git diff",
  "git blame",
  "git status",
  "git ls-files",
  "git grep",
  "git rev-parse",
];

const ALWAYS_DISALLOWED = ["NotebookEdit", "WebFetch", "WebSearch", "Task", "TodoWrite"];
const WRITE_TOOLS = ["Edit", "Write"];
const READ_TOOLS = ["Read", "Grep", "Glob"];

export const claudeToolsFor = (access: AgentAccess): string[] => {
  switch (access) {
    case "none":
      return [];
    case "read":
      return READ_TOOLS;
    case "shell":
      return [...READ_TOOLS, "Bash"];
    case "write":
      return [...READ_TOOLS, ...WRITE_TOOLS, "Bash"];
  }
};

export type Invocation = {
  command: string;
  args: string[];
  stdin: string;
  files: { path: string; content: string }[];
  cleanupDir: string;
};

export const buildClaudeInvocation = (
  profile: Pick<ProviderProfile, "command" | "model" | "effort">,
  task: AgentTask,
  tmpDir: string,
): Invocation => {
  const dir = join(tmpDir, `claude-${randomBytes(4).toString("hex")}`);
  const files: Invocation["files"] = [];
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--no-session-persistence",
    "--setting-sources",
    "",
    "--permission-mode",
    "dontAsk",
    "--strict-mcp-config",
  ];
  if (task.mcp && task.mcpSession) {
    const mcpFile = join(dir, "mcp.json");
    files.push({
      path: mcpFile,
      content: JSON.stringify({
        mcpServers: {
          [MCP_SERVER_NAME]: { type: "stdio", command: task.mcp.command, args: task.mcp.args },
        },
      }),
    });
    args.push("--mcp-config", mcpFile);
  }
  if (task.systemPrompt) {
    const promptFile = join(dir, "system.md");
    files.push({ path: promptFile, content: task.systemPrompt });
    args.push("--system-prompt-file", promptFile);
  }
  const bashRules = [...GIT_READ_COMMANDS, ...(task.allowedCommands ?? [])].flatMap((c) => [
    `Bash(${c})`,
    `Bash(${c}:*)`,
  ]);
  const access = task.access ?? "shell";
  const tools = claudeToolsFor(access);
  args.push("--tools", tools.join(","));
  const allowed = [
    ...tools.filter((tool) => tool !== "Bash"),
    ...(tools.includes("Bash") ? bashRules : []),
    ...(task.mcp ? [`mcp__${MCP_SERVER_NAME}`] : []),
  ];
  if (allowed.length) args.push("--allowedTools", allowed.join(","));
  const disallowed = [...ALWAYS_DISALLOWED, ...WRITE_TOOLS.filter((tool) => !tools.includes(tool))];
  args.push("--disallowedTools", disallowed.join(","));
  const model = task.model ?? profile.model;
  if (model) args.push("--model", model);
  const effort = task.effort ?? profile.effort;
  if (effort) args.push("--effort", effort);
  return { command: profile.command, args, stdin: task.prompt, files, cleanupDir: dir };
};
