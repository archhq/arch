import { effectiveTokens, formatTokens } from "@arch/schema";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { percent, progressBar, truncate } from "@/shared/lib/text.ts";
import type { RunningBatch, ScanProgress } from "../model/scan-progress-state.ts";

export type ProgressRow = { key: string; text: string; color?: string };

const BAR_MARGIN = 8;
const MAX_BAR_WIDTH = 60;

const runningRow = (running: RunningBatch, width: number): ProgressRow => {
  const retry = running.attempt > 1 ? " · retry" : "";
  const activity = running.activity === "" ? "" : ` · ${running.activity}`;
  const text = `${glyphs.running} #${running.batch} ${running.group} (${running.files} files${retry})${activity}`;
  return { key: `batch-${running.batch}`, text: truncate(text, width), color: theme.accent };
};

export const scanProgressRows = (progress: ScanProgress, width: number): ProgressRow[] => {
  const tokens = formatTokens(effectiveTokens(progress.usage));
  const summary = `arch scan · ${progress.batchesDone}/${progress.batches} batches · ${progress.filesDone}/${progress.files} files · ${progress.edges} edges · ${tokens} tokens`;
  const barWidth = Math.max(0, Math.min(MAX_BAR_WIDTH, width - BAR_MARGIN));
  const bar = progressBar(
    progress.filesDone,
    progress.files,
    barWidth,
    glyphs.barFull,
    glyphs.barEmpty,
  );
  const rows: ProgressRow[] = [
    { key: "summary", text: truncate(summary, width) },
    { key: "bar", text: `${bar} ${percent(progress.filesDone, progress.files)}`, color: theme.ok },
    ...[...progress.running]
      .sort((left, right) => left.batch - right.batch)
      .map((running) => runningRow(running, width)),
  ];
  if (progress.failed > 0) {
    rows.push({
      key: "failed",
      text: `${glyphs.failed} ${progress.failed} files failed`,
      color: theme.error,
    });
  }
  return rows;
};
