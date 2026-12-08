import { join } from "node:path";

export const ARCH_DIR = "arch";

export type ProjectPaths = {
  root: string;
  archDir: string;
  specPath: string;
  configPath: string;
  factsPath: string;
};

export const projectPaths = (root: string): ProjectPaths => ({
  root,
  archDir: join(root, ARCH_DIR),
  specPath: join(root, ARCH_DIR, "spec.js"),
  configPath: join(root, ARCH_DIR, "arch.config.js"),
  factsPath: join(root, ARCH_DIR, "facts.json"),
});
