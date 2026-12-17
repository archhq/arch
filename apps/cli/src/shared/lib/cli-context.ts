import { type AdapterRegistry } from "@arch/providers";
import { type ArchPaths } from "@arch/store";
import { type Prompter } from "./prompter.ts";

export type CliContext = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  paths: ArchPaths;
  interactive: boolean;
  color: boolean;
  out: (text: string) => void;
  err: (text: string) => void;
  prompter: Prompter;
  registry: AdapterRegistry;
  mcpCommand: { command: string; args: string[] };
  version: string;
  now(): number;
  onInterrupt?: (listener: () => void) => () => void;
  onActivity?: (text: string) => void;
};
