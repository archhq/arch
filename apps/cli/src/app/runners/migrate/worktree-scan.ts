import { scanProject } from "@arch/facts";
import type { ScanOutcome } from "@arch/migrate";
import type { ArchConfig, Facts, ProviderProfile, Spec } from "@arch/schema";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { createScanAgent } from "@/app/runners/scan/scan-agent.ts";

export type WorktreeScanOptions = {
  worktree: string;
  spec: Spec;
  config: ArchConfig;
  profile: ProviderProfile;
};

/** Scans the files the task changed in the worktree; a file the agent could not report on fails the gate. */
export const createWorktreeScan =
  (ctx: CliContext, options: WorktreeScanOptions) =>
  async (previous: Facts, signal: AbortSignal): Promise<ScanOutcome> => {
    try {
      const { facts, report } = await scanProject({
        root: options.worktree,
        spec: options.spec,
        config: options.config,
        previous,
        isFullScan: false,
        runBatch: createScanAgent(ctx, options.profile, options.worktree),
        scannedWith: {
          provider: options.profile.name,
          model: options.profile.fastModel ?? options.profile.model,
        },
        signal,
      });
      if (report.failed.length > 0) {
        return {
          ok: false,
          error: report.failed
            .slice(0, 10)
            .map((file) => `${file.path}: ${file.reason}`)
            .join("\n"),
        };
      }
      return { ok: true, facts };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  };
