import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";
import { basename, matchesGlob } from "node:path";
import type { ScanConfig } from "@arch/schema";

const ALWAYS_EXCLUDED = ["arch/**", ".arch/**", ".git/**", "**/node_modules/**"];
const LOCKFILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "bun.lock",
  "Cargo.lock",
  "Gemfile.lock",
  "poetry.lock",
  "composer.lock",
  "go.sum",
]);
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

const gitFiles = (root: string): string[] | undefined => {
  try {
    const output = execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      {
        cwd: root,
        encoding: "utf8",
        maxBuffer: GIT_MAX_BUFFER,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    return output.split("\0").filter((path) => path !== "");
  } catch {
    return undefined;
  }
};

const walkedFiles = (root: string): string[] =>
  globSync("**/*", {
    cwd: root,
    withFileTypes: true,
    exclude: (entry) => entry.name === "node_modules" || entry.name === ".git",
  })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      `${entry.parentPath}/${entry.name}`.slice(root.length + 1).replaceAll("\\", "/"),
    );

const matchesAny = (path: string, patterns: readonly string[]): boolean =>
  patterns.some((pattern) => matchesGlob(path, pattern));

export const filterScanFiles = (paths: readonly string[], scan: ScanConfig): string[] =>
  [...new Set(paths)]
    .filter((path) => matchesAny(path, scan.include))
    .filter((path) => !matchesAny(path, [...ALWAYS_EXCLUDED, ...scan.exclude]))
    .filter((path) => !LOCKFILES.has(basename(path)))
    .sort();

export const listProjectFiles = (root: string, scan: ScanConfig): string[] =>
  filterScanFiles(gitFiles(root) ?? walkedFiles(root), scan);
