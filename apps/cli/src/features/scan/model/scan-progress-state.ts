import type { ScanEvent } from "@arch/facts";
import { type Cases, type TokenUsage, emptyUsage, match } from "@arch/schema";
import { type ExternalStore, createExternalStore } from "@/shared/lib/external-store.ts";

export type RunningBatch = {
  batch: number;
  group: string;
  files: number;
  attempt: number;
  activity: string;
};

export type ScanProgress = {
  files: number;
  batches: number;
  batchesDone: number;
  filesDone: number;
  edges: number;
  failed: number;
  running: RunningBatch[];
  usage: TokenUsage;
  isDone: boolean;
};

export const initialScanProgress = (): ScanProgress => ({
  files: 0,
  batches: 0,
  batchesDone: 0,
  filesDone: 0,
  edges: 0,
  failed: 0,
  running: [],
  usage: emptyUsage(),
  isDone: false,
});

const finishBatch = (
  state: ScanProgress,
  event: Extract<ScanEvent, { type: "batch-done" }>,
): ScanProgress => {
  const finished = state.running.find((running) => running.batch === event.batch);
  return {
    ...state,
    batchesDone: state.batchesDone + 1,
    filesDone: state.filesDone + (finished?.files ?? 0),
    edges: state.edges + event.edges,
    failed: state.failed + event.failed,
    running: state.running.filter((running) => running.batch !== event.batch),
  };
};

const startBatch = (
  state: ScanProgress,
  event: Extract<ScanEvent, { type: "batch-start" }>,
): ScanProgress => {
  const others = state.running.filter((running) => running.batch !== event.batch);
  const started = {
    batch: event.batch,
    group: event.group,
    files: event.files,
    attempt: event.attempt,
    activity: "",
  };
  return { ...state, running: [...others, started] };
};

const reducers = (state: ScanProgress): Cases<"type", ScanEvent, ScanProgress> => ({
  "scan-start": (event) => ({ ...state, files: event.files, batches: event.batches }),
  "batch-start": (event) => startBatch(state, event),
  agent: (event) => ({
    ...state,
    running: state.running.map((running) =>
      running.batch === event.batch ? { ...running, activity: event.text } : running,
    ),
  }),
  "batch-done": (event) => finishBatch(state, event),
  tokens: (event) => ({ ...state, usage: event.usage }),
  "scan-done": () => ({ ...state, isDone: true, running: [] }),
});

export const reduceScanProgress = (state: ScanProgress, event: ScanEvent): ScanProgress =>
  match(event, "type", reducers(state));

export type ScanProgressStore = ExternalStore<ScanProgress, ScanEvent>;

export const createScanProgressStore = (): ScanProgressStore =>
  createExternalStore(initialScanProgress(), reduceScanProgress);
