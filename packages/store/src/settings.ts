import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ProvidersFile, formatIssues } from "@arch/schema";
import envPaths from "env-paths";
import type { z } from "zod";

export type ArchPaths = {
  config: string;
  cache: string;
};

const PRIVATE_FILE_MODE = 0o600;

export function archPaths(env: NodeJS.ProcessEnv = process.env): ArchPaths {
  const base = env.ARCH_HOME
    ? { config: join(env.ARCH_HOME, "config"), cache: join(env.ARCH_HOME, "cache") }
    : (() => {
        const paths = envPaths("arch", { suffix: "" });
        return { config: paths.config, cache: paths.cache };
      })();
  return {
    config: env.ARCH_CONFIG_DIR ?? base.config,
    cache: env.ARCH_CACHE_DIR ?? base.cache,
  };
}

export const providersPath = (paths: ArchPaths) => join(paths.config, "providers.json");
export const sessionsPath = (paths: ArchPaths) => join(paths.cache, "sessions");
export const projectStatePath = (root: string) => join(root, ".arch", "state.db");

export class SettingsError extends Error {
  readonly file: string;
  constructor(file: string, message: string) {
    super(`${file}: ${message}`);
    this.file = file;
    this.name = "SettingsError";
  }
}

function readJson<S extends z.ZodType>(file: string, schema: S): z.infer<S> | undefined {
  if (!existsSync(file)) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new SettingsError(file, `invalid JSON (${(error as Error).message})`);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new SettingsError(file, formatIssues(parsed.error).join("; "));
  return parsed.data;
}

export function writeJsonAtomic(file: string, data: unknown, mode?: number): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode });
  renameSync(tmp, file);
}

export function loadProviders(paths: ArchPaths): ProvidersFile | undefined {
  return readJson(providersPath(paths), ProvidersFile);
}

export function saveProviders(paths: ArchPaths, file: ProvidersFile): void {
  const parsed = ProvidersFile.safeParse(file);
  if (!parsed.success) {
    throw new SettingsError(providersPath(paths), formatIssues(parsed.error).join("; "));
  }
  const { $schema: _ignored, ...rest } = parsed.data;
  writeJsonAtomic(providersPath(paths), rest, PRIVATE_FILE_MODE);
}
