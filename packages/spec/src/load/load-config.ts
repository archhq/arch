import { existsSync } from "node:fs";
import { ArchConfig, formatIssuePath } from "@arch/schema";
import type { SpecIssue } from "../spec-result.ts";
import { type LoadSpecOptions, loadDataModule } from "./load-data-module.ts";

export type ConfigResult = { ok: true; config: ArchConfig } | { ok: false; issues: SpecIssue[] };

export const parseConfig = (value: unknown): ConfigResult => {
  const parsed = ArchConfig.safeParse(value);
  if (parsed.success) return { ok: true, config: parsed.data };
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      path: formatIssuePath(issue.path),
      message: issue.message,
    })),
  };
};

export const loadConfig = async (
  configPath: string,
  options: LoadSpecOptions = {},
): Promise<ConfigResult> => {
  if (!existsSync(configPath)) return parseConfig({});
  const loaded = await loadDataModule({
    path: configPath,
    label: "config",
    missingMessage: `no config at ${configPath}`,
    ...options,
  });
  return loaded.ok ? parseConfig(loaded.value) : loaded;
};
