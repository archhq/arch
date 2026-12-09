import { formatTokens } from "@arch/schema";
import type { MigrationReport } from "./migration-report.ts";

const seconds = (ms: number): string => {
  const total = Math.round(ms / 1000);
  return total < 60
    ? `${total}s`
    : `${Math.floor(total / 60)}m${String(total % 60).padStart(2, "0")}s`;
};

const tokens = (report: MigrationReport): string =>
  formatTokens(
    report.usage.inputTokens + report.usage.outputTokens + report.usage.cachedInputTokens,
  );

const headline = (report: MigrationReport): string =>
  `${report.status} · ${report.summary} · ${tokens(report)} tokens · ${seconds(report.durationMs)}`;

const nextSteps = (report: MigrationReport): string[] =>
  report.status === "done"
    ? [`Review the branch, then merge it: git merge ${report.branch}`]
    : [`Fix what stopped it, then run: arch migrate --resume ${report.migrationId}`];

export const formatReportText = (report: MigrationReport): string =>
  [
    `Migration on branch ${report.branch}: ${headline(report)}`,
    ...report.tasks.map(
      (row) =>
        `  ${row.key}  ${row.status.padEnd(9)} ${row.title}${
          row.attempts > 1 ? `  (${row.attempts} attempts)` : ""
        }`,
    ),
    ...(report.violations.remaining.length > 0
      ? ["Violations left:", ...report.violations.remaining.map((line) => `  ${line}`)]
      : []),
    ...(report.staleFiles.length > 0
      ? [
          `Facts are stale for ${report.staleFiles.length} files; run arch scan --all in the branch.`,
        ]
      : []),
    ...nextSteps(report),
  ].join("\n") + "\n";

/** The report as markdown for a pull request. */
export const formatReportMarkdown = (report: MigrationReport): string =>
  [
    `# arch migration \`${report.branch}\``,
    "",
    `**${report.status}** · ${report.summary} · ${tokens(report)} tokens · ${seconds(report.durationMs)}`,
    "",
    "| Task | Title | Status | Attempts | Commit |",
    "| --- | --- | --- | --- | --- |",
    ...report.tasks.map(
      (row) =>
        `| ${row.key} | ${row.title.replaceAll("|", "\\|")} | ${row.status} | ${row.attempts} | ${
          row.commitSha ? `\`${row.commitSha.slice(0, 7)}\`` : ""
        } |`,
    ),
    "",
    `Violations: ${report.violations.before} → ${report.violations.after}`,
    ...(report.violations.remaining.length > 0
      ? ["", "Left:", ...report.violations.remaining.map((line) => `- ${line}`)]
      : []),
    ...(report.blocked.length > 0 ? ["", `Blocked: ${report.blocked.join(", ")}`] : []),
    "",
    ...nextSteps(report),
    "",
  ].join("\n");
