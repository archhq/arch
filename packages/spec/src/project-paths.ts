import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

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

const isProjectRoot = (dir: string): boolean =>
  existsSync(join(dir, ARCH_DIR, "spec.js")) || existsSync(join(dir, ".git"));

export const findProjectRoot = (cwd: string): string => {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (isProjectRoot(dir)) return dir;
    if (dirname(dir) === dir) return resolve(cwd);
  }
};
