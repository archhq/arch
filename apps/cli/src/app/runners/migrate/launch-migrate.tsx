import type { MigrationEvent, PauseDecision, PauseRequest } from "@arch/migrate";
import type { TaskStatus } from "@arch/schema";
import { createMigrateStore } from "@/features/migrate/model/migrate-state.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { MigrateView } from "@/views/migrate/migrate-view.tsx";

export type MigrateScreen = {
  onEvent(event: MigrationEvent): void;
  decide(request: PauseRequest): Promise<PauseDecision>;
  waitIfPaused(): Promise<void>;
  shouldStop(): boolean;
  close(): Promise<void>;
};

export type MigrateScreenOptions = {
  tasks: { key: string; title: string; status: TaskStatus }[];
  /** Called when the person quits; the run is interrupted. */
  onQuit(): void;
  /** Lines the event formatter made, for the log. */
  describe(event: MigrationEvent): string | undefined;
  streams?: TuiStreams;
};

export const launchMigrateScreen = (options: MigrateScreenOptions): MigrateScreen => {
  const store = createMigrateStore(options.tasks);
  let isPaused = false;
  let stopAfterTask = false;
  let release: (() => void) | undefined;
  let answer: ((decision: PauseDecision) => void) | undefined;
  const resume = () => {
    release?.();
    release = undefined;
  };
  const tui = openTui(
    <MigrateView
      store={store}
      controls={{
        onPause: (value) => {
          isPaused = value;
          if (!value) resume();
        },
        onStopAfter: (value) => {
          stopAfterTask = value;
        },
        onQuit: () => {
          options.onQuit();
          resume();
          answer?.({ kind: "stop" });
        },
        onDecide: (decision) => {
          store.dispatch({ type: "ui.question", request: null });
          answer?.(decision);
          answer = undefined;
        },
      }}
    />,
    options.streams,
  );
  return {
    onEvent: (event) => {
      store.dispatch(event);
      const line = options.describe(event);
      if (line !== undefined) store.dispatch({ type: "ui.log", line });
    },
    decide: (request) =>
      new Promise((resolve) => {
        answer = resolve;
        store.dispatch({ type: "ui.question", request });
      }),
    waitIfPaused: () =>
      isPaused ? new Promise<void>((resolve) => (release = resolve)) : Promise.resolve(),
    shouldStop: () => stopAfterTask,
    close: async () => {
      tui.close();
      await tui.done;
    },
  };
};
