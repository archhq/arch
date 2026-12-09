import { glyphs, theme } from "@/shared/lib/theme.ts";
import { truncate } from "@/shared/lib/text.ts";
import type { MigrateState, TaskLine } from "../model/migrate-state.ts";

export type MigrateRow = { key: string; text: string; color?: string };

const MARK: Record<TaskLine["status"], { glyph: string; color: string }> = {
  pending: { glyph: "○", color: theme.muted },
  running: { glyph: glyphs.running, color: theme.accent },
  gate: { glyph: glyphs.running, color: theme.accent },
  committed: { glyph: glyphs.done, color: theme.ok },
  paused: { glyph: "‖", color: theme.warning },
  skipped: { glyph: "–", color: theme.muted },
  failed: { glyph: glyphs.failed, color: theme.error },
};

const detail = (task: TaskLine): string => {
  if (task.status === "committed") return task.sha ? ` ${task.sha.slice(0, 7)}` : "";
  if (task.status !== "running") return "";
  const where = task.stage === "agent" ? (task.role ?? "agent") : `gate ${task.stage}`;
  const activity = task.activity === "" ? "" : ` · ${task.activity.split("\n")[0]}`;
  return ` · attempt ${task.attempt} · ${where}${activity}`;
};

const taskRow = (task: TaskLine, width: number): MigrateRow => {
  const mark = MARK[task.status];
  return {
    key: `task-${task.key}`,
    text: truncate(`${mark.glyph} ${task.key} ${task.title}${detail(task)}`, width),
    color: mark.color,
  };
};

const gateRows = (state: MigrateState, width: number): MigrateRow[] => {
  if (!state.lastGate)
    return [{ key: "gate-none", text: "no gate has run yet", color: theme.muted }];
  const { task, result } = state.lastGate;
  return [
    { key: "gate-head", text: `gates of ${task}: ${result.passed ? "passed" : "failed"}` },
    ...result.checks.map((check, index) => ({
      key: `gate-${index}`,
      text: truncate(
        `  ${check.ok ? glyphs.done : glyphs.failed} ${check.name}: ${check.summary}`,
        width,
      ),
      color: check.ok ? theme.ok : theme.error,
    })),
  ];
};

const questionRows = (state: MigrateState, width: number): MigrateRow[] => {
  const request = state.question;
  if (!request) return [];
  return [
    {
      key: "question",
      text: truncate(
        `${request.task.key} did not pass after ${request.attempts.length} attempts. What now?`,
        width,
      ),
      color: theme.warning,
    },
    ...request.feedback
      .split("\n")
      .slice(0, 6)
      .map((line, index) => ({
        key: `feedback-${index}`,
        text: truncate(`  ${line}`, width),
        color: theme.muted,
      })),
  ];
};

const statusLine = (state: MigrateState): string => {
  const committed = state.tasks.filter((task) => task.status === "committed").length;
  const flags = [
    state.isPaused ? "paused after this step" : "",
    state.stopAfterTask ? "will stop after this task" : "",
    state.isDone ? "finished" : "",
  ].filter((flag) => flag !== "");
  return `arch migrate · ${committed}/${state.tasks.length} tasks${flags.length > 0 ? ` · ${flags.join(" · ")}` : ""}`;
};

/** The screen as rows of text: a header, the tasks, then the log, the gate details or the question when open. */
export const migrateRows = (state: MigrateState, width: number): MigrateRow[] => [
  { key: "head", text: truncate(statusLine(state), width) },
  ...state.tasks.map((task) => taskRow(task, width)),
  ...(state.showGate ? gateRows(state, width) : []),
  ...(state.showLog
    ? state.log.slice(-12).map((line, index) => ({
        key: `log-${index}`,
        text: truncate(line, width),
        color: theme.muted,
      }))
    : []),
  ...questionRows(state, width),
];
