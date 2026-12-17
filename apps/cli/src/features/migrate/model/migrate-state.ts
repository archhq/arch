import type { MigrationEvent, PauseRequest } from "@arch/migrate";
import { type Cases, type GateCheck, type GateResult, type TaskStatus, match } from "@arch/schema";
import { type ExternalStore, createExternalStore } from "@/shared/lib/external-store.ts";

export type TaskLine = {
  key: string;
  title: string;
  status: TaskStatus;
  attempt: number;
  role: "migrate" | "fix" | null;
  stage: string;
  activity: string;
  sha: string | null;
  dependsOn: string[];
  startedAt: number | null;
  finishedAt: number | null;
  failure: string;
  checks: GateCheck[];
};

export type MigrateMeta = {
  branch: string;
  migrateRole: string;
  fixRole: string;
  maxAttempts: number;
};

export type TaskSeed = { key: string; title: string; status: TaskStatus; dependsOn?: string[] };

export type MigrateState = {
  meta: MigrateMeta | null;
  at: number;
  startedAt: number | null;
  tasks: TaskLine[];
  log: string[];
  lastGate: { task: string; result: GateResult } | null;
  /** Set while a task has used all its attempts and the person must decide. */
  question: PauseRequest | null;
  isPaused: boolean;
  stopAfterTask: boolean;
  isDone: boolean;
  showLog: boolean;
  showGate: boolean;
};

export type MigrateAction =
  | MigrationEvent
  | { type: "ui.clock"; at: number }
  | { type: "ui.question"; request: PauseRequest | null }
  | { type: "ui.paused"; value: boolean }
  | { type: "ui.stop-after"; value: boolean }
  | { type: "ui.log"; line: string }
  | { type: "ui.toggle-log" }
  | { type: "ui.toggle-gate" };

const LOG_LIMIT = 200;

export const initialMigrateState = (
  tasks: readonly TaskSeed[],
  meta: MigrateMeta | null = null,
): MigrateState => ({
  meta,
  at: 0,
  startedAt: null,
  tasks: tasks.map((task) => ({
    key: task.key,
    title: task.title,
    status: task.status,
    dependsOn: task.dependsOn ?? [],
    attempt: 0,
    role: null,
    stage: "",
    activity: "",
    sha: null,
    startedAt: null,
    finishedAt: null,
    failure: "",
    checks: [],
  })),
  log: [],
  lastGate: null,
  question: null,
  isPaused: false,
  stopAfterTask: false,
  isDone: false,
  showLog: false,
  showGate: false,
});

const patchTask = (state: MigrateState, key: string, patch: Partial<TaskLine>): MigrateState => ({
  ...state,
  tasks: state.tasks.map((task) => (task.key === key ? { ...task, ...patch } : task)),
});

const firstFailure = (result: GateResult): string => {
  const check = result.checks.find((candidate) => !candidate.ok);
  return check ? `${check.name}: ${check.summary}` : "";
};

const logged = (state: MigrateState, line: string | undefined): MigrateState =>
  line === undefined ? state : { ...state, log: [...state.log, line].slice(-LOG_LIMIT) };

const reducers = (state: MigrateState): Cases<"type", MigrateAction, MigrateState> => ({
  "migration.started": () => ({ ...state, startedAt: state.at }),
  "task.started": (event) =>
    patchTask(state, event.task, {
      status: "running",
      attempt: event.attempt,
      role: event.role,
      stage: "agent",
      activity: "",
      checks: [],
      startedAt: state.tasks.find((task) => task.key === event.task)?.startedAt ?? state.at,
    }),
  "agent.activity": (event) => patchTask(state, event.task, { activity: event.text }),
  "task.reported": (event) =>
    patchTask(state, event.task, { stage: "reported", activity: event.summary }),
  "gate.stage": (event) => patchTask(state, event.task, { stage: event.stage }),
  "gate.result": (event) => ({
    ...patchTask(state, event.task, {
      stage: "",
      checks: event.result.checks,
      failure: event.result.passed ? "" : firstFailure(event.result),
    }),
    lastGate: { task: event.task, result: event.result },
  }),
  "task.committed": (event) =>
    patchTask(state, event.task, {
      status: "committed",
      sha: event.sha,
      stage: "",
      activity: "",
      failure: "",
      checks: [],
      finishedAt: state.at,
    }),
  "task.paused": (event) => patchTask(state, event.task, { status: "paused", stage: "" }),
  "task.skipped": (event) => patchTask(state, event.task, { status: "skipped", stage: "" }),
  "migration.finished": () => ({ ...state, isDone: true }),
  "ui.clock": (action) => ({ ...state, at: action.at }),
  "ui.question": (action) => ({ ...state, question: action.request }),
  "ui.paused": (action) => ({ ...state, isPaused: action.value }),
  "ui.stop-after": (action) => ({ ...state, stopAfterTask: action.value }),
  "ui.log": (action) => logged(state, action.line),
  "ui.toggle-log": () => ({ ...state, showLog: !state.showLog, showGate: false }),
  "ui.toggle-gate": () => ({ ...state, showGate: !state.showGate, showLog: false }),
});

export const reduceMigrate = (state: MigrateState, action: MigrateAction): MigrateState =>
  match(action, "type", reducers(state));

export type MigrateStore = ExternalStore<MigrateState, MigrateAction>;

export const createMigrateStore = (
  tasks: readonly TaskSeed[],
  meta: MigrateMeta | null = null,
): MigrateStore => createExternalStore(initialMigrateState(tasks, meta), reduceMigrate);
