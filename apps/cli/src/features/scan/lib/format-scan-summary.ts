import type { ScanReport } from "@arch/facts";
import { effectiveTokens, formatTokens } from "@arch/schema";
import type { Colors } from "@/shared/lib/colors.ts";
import { plural } from "@/shared/lib/format.ts";

const MAX_LISTED = 20;

const listed = <T>(items: readonly T[], line: (item: T) => string): string[] => {
  const shown = items.slice(0, MAX_LISTED).map(line);
  const more = items.length - shown.length;
  return more > 0 ? [...shown, `  … and ${more} more`] : shown;
};

export const formatScanSummary = (report: ScanReport, factsFile: string, c: Colors): string => {
  const tokens = formatTokens(effectiveTokens(report.usage));
  const lines = [
    `${c.green("✓")} Scanned ${plural(report.scanned, "file")}: ${plural(report.edges, "edge")} · ${tokens} tokens → ${factsFile}`,
  ];
  if (report.rejected.length > 0) {
    lines.push(
      c.yellow(`Dropped ${plural(report.rejected.length, "edge")} without matching evidence:`),
    );
    lines.push(
      ...listed(
        report.rejected,
        (edge) => `  ${edge.file}:${edge.line} → ${edge.to} (${edge.reason})`,
      ),
    );
  }
  if (report.failed.length > 0) {
    lines.push(
      c.red(`${plural(report.failed.length, "file")} not scanned; run \`arch scan\` again:`),
    );
    lines.push(...listed(report.failed, (file) => `  ${file.path}: ${file.reason}`));
  }
  if (report.skipped.length > 0) {
    lines.push(
      c.dim(`Skipped ${plural(report.skipped.length, "file")} (binary, too large or unreadable)`),
    );
  }
  return `${lines.join("\n")}\n`;
};
