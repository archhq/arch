import { type TextLine, type TextRun, plainLine } from "@/shared/lib/text-runs.ts";
import { truncate } from "@/shared/lib/text.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import type { MigrateState, TaskLine } from "../model/migrate-state.ts";

export type MigrateLook = { width: number; tick: number; now: number };

const KEY_WIDTH = 4;
const STATUS_WIDTH = 30;
const BAR_WIDTH = 36;
const LOG_ROWS = 10;
const SPINNER = ["◐", "◓", "◑", "◒"] as const;
const STAGES = ["files", "scan", "rules", "commands"] as const;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export const clock = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, "0");
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest}`;
};

const markOf = (task: TaskLine, tick: number): { glyph: string; color: string } => {
  if (task.status === "running" || task.status === "gate")
    return { glyph: SPINNER[tick % SPINNER.length]!, color: theme.warning };
  const marks: Record<TaskLine["status"], { glyph: string; color: string }> = {
    pending: { glyph: "○", color: theme.muted },
    running: { glyph: glyphs.running, color: theme.warning },
    gate: { glyph: glyphs.running, color: theme.warning },
    committed: { glyph: glyphs.done, color: theme.ok },
    paused: { glyph: "‖", color: theme.warning },
    skipped: { glyph: "–", color: theme.muted },
    failed: { glyph: glyphs.failed, color: theme.error },
  };
  return marks[task.status];
};

const statusOf = (state: MigrateState, task: TaskLine, now: number): string => {
  const max = state.meta?.maxAttempts;
  const waits = task.dependsOn.filter(
    (key) => state.tasks.find((other) => other.key === key)?.status !== "committed",
  );
  const by: Record<TaskLine["status"], () => string> = {
    pending: () => (waits.length > 0 ? `waits ${waits.join(" ")}` : ""),
    running: () =>
      [
        `attempt ${task.attempt}${max ? `/${max}` : ""}`,
        task.stage === "agent" || task.stage === "" ? (task.role ?? "agent") : "gate",
        clock(now - (task.startedAt ?? now)),
      ].join(" · "),
    gate: () => "gate",
    committed: () =>
      `${task.startedAt === null || task.finishedAt === null ? "" : `${clock(task.finishedAt - task.startedAt)}  `}${task.sha?.slice(0, 7) ?? ""}`.trim(),
    paused: () => "paused",
    skipped: () => "skipped",
    failed: () => "failed",
  };
  return by[task.status]();
};

const taskLine = (state: MigrateState, task: TaskLine, look: MigrateLook): TextLine => {
  const mark = markOf(task, look.tick);
  const status = truncate(statusOf(state, task, look.now), STATUS_WIDTH);
  const room = Math.max(8, look.width - KEY_WIDTH - status.length - 6);
  const title = truncate(task.title, room);
  const gap = Math.max(2, look.width - 3 - KEY_WIDTH - 1 - title.length - status.length);
  const isActive = task.status === "running" || task.status === "gate";
  const dim = task.status === "pending" || task.status === "skipped";
  return {
    key: `task-${task.key}`,
    runs: [
      { text: ` ${mark.glyph} `, color: mark.color },
      { text: task.key.padEnd(KEY_WIDTH), color: theme.muted },
      { text: title, ...(isActive ? { bold: true } : dim ? { color: theme.muted } : {}) },
      { text: " ".repeat(gap) },
      { text: status, color: isActive ? theme.warning : theme.muted },
    ],
  };
};

const treeLine = (
  key: string,
  isLast: boolean,
  name: string,
  mark: TextRun,
  text: string,
): TextLine => ({
  key,
  runs: [
    { text: `   ${isLast ? "└" : "├"} `, color: theme.muted },
    { text: name.padEnd(9), color: theme.muted },
    mark,
    ...(text === "" ? [] : [{ text: ` ${text}`, color: theme.muted }]),
  ],
});

const gateTree = (task: TaskLine, look: MigrateLook): TextLine[] => {
  if (task.stage === "" && task.checks.length > 0) {
    return task.checks.map((check, index) =>
      treeLine(
        `check-${task.key}-${check.id}`,
        index === task.checks.length - 1,
        check.id,
        check.ok
          ? { text: glyphs.done, color: theme.ok }
          : { text: glyphs.failed, color: theme.error },
        check.summary,
      ),
    );
  }
  const current = STAGES.indexOf(task.stage as (typeof STAGES)[number]);
  if (current === -1) return [];
  return STAGES.map((stage, index) => {
    const mark: TextRun =
      index < current
        ? { text: glyphs.done, color: theme.ok }
        : index === current
          ? { text: SPINNER[look.tick % SPINNER.length]!, color: theme.warning }
          : { text: "○", color: theme.muted };
    return treeLine(`stage-${task.key}-${stage}`, index === STAGES.length - 1, stage, mark, "");
  });
};

const progressLine = (state: MigrateState, look: MigrateLook): TextLine => {
  const total = state.tasks.length;
  const done = state.tasks.filter((task) => task.status === "committed").length;
  const width = Math.min(BAR_WIDTH, Math.max(8, look.width - 20));
  const filled = total === 0 ? 0 : Math.round((width * done) / total);
  const since = state.startedAt ?? state.tasks.find((task) => task.startedAt !== null)?.startedAt;
  const elapsed = since === undefined || since === null ? "" : `  ${clock(look.now - since)}`;
  return {
    key: "progress",
    runs: [
      { text: " " },
      { text: "━".repeat(filled), color: theme.ok },
      { text: "─".repeat(width - filled), color: theme.muted },
      { text: `  ${done}/${total}${elapsed}`, color: theme.muted },
    ],
  };
};

const headerLine = (state: MigrateState): TextLine => {
  const flags = [
    state.isPaused ? "paused after this step" : "",
    state.stopAfterTask ? "will stop after this task" : "",
    state.isDone ? "finished" : "",
  ].filter((flag) => flag !== "");
  const meta = state.meta;
  return {
    key: "head",
    runs: [
      { text: " arch migrate", bold: true },
      ...(meta ? [{ text: `  ${meta.branch}`, color: theme.accent }] : []),
      ...(meta
        ? [{ text: `   migrate: ${meta.migrateRole}  fix: ${meta.fixRole}`, color: theme.muted }]
        : []),
      ...(flags.length > 0 ? [{ text: `   ${flags.join(" · ")}`, color: theme.warning }] : []),
    ],
  };
};

const activityLines = (state: MigrateState): TextLine[] => {
  const running = state.tasks.find((task) => task.status === "running");
  if (!running) return [];
  const role =
    running.role === "fix" ? state.meta?.fixRole : (state.meta?.migrateRole ?? running.role);
  const activity = running.activity.split("\n")[0] ?? "";
  return [
    ...(activity === ""
      ? []
      : [
          {
            key: "activity",
            runs: [
              { text: ` ${role ?? "agent"} ›`, color: theme.accent },
              { text: ` ${activity}`, color: theme.muted },
            ],
          },
        ]),
    ...(running.failure === ""
      ? []
      : [
          {
            key: "failure",
            runs: [
              { text: ` attempt ${running.attempt - 1} failed: `, color: theme.error },
              { text: running.failure, color: theme.muted },
            ],
          },
        ]),
  ];
};

const gateDetails = (state: MigrateState): TextLine[] => {
  if (!state.lastGate)
    return [plainLine("gate-none", " no gate has run yet", { color: theme.muted })];
  const { task, result } = state.lastGate;
  return [
    plainLine("gate-head", ` gates of ${task}: ${result.passed ? "passed" : "failed"}`, {
      bold: true,
    }),
    ...result.checks.map((check, index) =>
      plainLine(
        `gate-${index}`,
        `   ${check.ok ? glyphs.done : glyphs.failed} ${check.name}: ${check.summary}`,
        { color: check.ok ? theme.ok : theme.error },
      ),
    ),
  ];
};

const questionLines = (state: MigrateState): TextLine[] => {
  const request = state.question;
  if (!request) return [];
  return [
    plainLine(
      "question",
      ` ${request.task.key} did not pass after ${request.attempts.length} attempts. What now?`,
      { color: theme.warning, bold: true },
    ),
    ...request.feedback
      .split("\n")
      .slice(0, 6)
      .map((line, index) => plainLine(`feedback-${index}`, `   ${line}`, { color: theme.muted })),
  ];
};

const BLANK = (key: string): TextLine => plainLine(key, " ");

export const migrateLines = (state: MigrateState, look: MigrateLook): TextLine[] => [
  headerLine(state),
  BLANK("gap-head"),
  ...state.tasks.flatMap((task) => [
    taskLine(state, task, look),
    ...(task.status === "running" ? gateTree(task, look) : []),
  ]),
  BLANK("gap-progress"),
  progressLine(state, look),
  ...activityLines(state),
  ...(state.showGate ? [BLANK("gap-gate"), ...gateDetails(state)] : []),
  ...(state.showLog
    ? [
        BLANK("gap-log"),
        ...state.log
          .slice(-LOG_ROWS)
          .map((line, index) => plainLine(`log-${index}`, ` ${line}`, { color: theme.muted })),
      ]
    : []),
  ...(state.question ? [BLANK("gap-question"), ...questionLines(state)] : []),
];
