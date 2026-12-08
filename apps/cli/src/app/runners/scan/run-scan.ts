import { relative } from "node:path";
import { type ScanEvent, type ScanProjectResult, scanProject, writeFacts } from "@arch/facts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { colors } from "@/shared/lib/colors.ts";
import { EXIT } from "@/shared/lib/errors.ts";
import { formatScanLine } from "@/features/scan/lib/format-scan-line.ts";
import { formatScanSummary } from "@/features/scan/lib/format-scan-summary.ts";
import { type Project, loadProject } from "@/app/runners/project/load-project.ts";
import { roleProvider } from "./role-provider.ts";
import { createScanAgent } from "./scan-agent.ts";

export type ScanArgs = { json?: boolean };

type ProgressSink = { onEvent(event: ScanEvent): void; close(): Promise<void> };

const lineProgress = (ctx: CliContext): ProgressSink => ({
  onEvent: (event) => {
    const line = formatScanLine(event);
    if (line !== undefined) ctx.err(`${line}\n`);
  },
  close: async () => {},
});

const openProgress = async (ctx: CliContext, args: ScanArgs): Promise<ProgressSink> => {
  if (args.json) return { onEvent: () => {}, close: async () => {} };
  if (!ctx.interactive) return lineProgress(ctx);
  const { launchScanProgress } = await import("@/app/runners/scan/launch-scan-progress.tsx");
  return launchScanProgress();
};

const abortOnInterrupt = (): { signal: AbortSignal; release(): void } => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once("SIGINT", abort);
  return { signal: controller.signal, release: () => process.off("SIGINT", abort) };
};

export const scanWithProgress = async (
  ctx: CliContext,
  project: Project,
  args: ScanArgs,
): Promise<ScanProjectResult> => {
  const profile = roleProvider(ctx, "scan", project.config);
  const progress = await openProgress(ctx, args);
  const interrupt = abortOnInterrupt();
  try {
    return await scanProject({
      root: project.paths.root,
      spec: project.spec,
      config: project.config,
      runBatch: createScanAgent(ctx, profile, project.paths.root),
      scannedWith: { provider: profile.name, model: profile.fastModel ?? profile.model },
      signal: interrupt.signal,
      onEvent: progress.onEvent,
    });
  } finally {
    interrupt.release();
    await progress.close();
  }
};

export const runScanCommand = async (ctx: CliContext, args: ScanArgs): Promise<number> => {
  const project = await loadProject(ctx, { isSpecRequired: false });
  const { facts, report } = await scanWithProgress(ctx, project, args);
  writeFacts(project.paths.factsPath, facts);
  if (args.json) ctx.out(`${JSON.stringify(report, null, 2)}\n`);
  else {
    const factsFile = relative(ctx.cwd, project.paths.factsPath) || project.paths.factsPath;
    ctx.out(formatScanSummary(report, factsFile, colors(ctx.color)));
  }
  return report.failed.length > 0 ? EXIT.error : EXIT.ok;
};
