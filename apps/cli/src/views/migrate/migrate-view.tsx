import { type Cases, ignore, match } from "@arch/schema";
import { Box, Text } from "ink";
import { useState, useSyncExternalStore } from "react";
import { useMigrateKeys } from "@/features/migrate/hooks/use-migrate-keys.ts";
import {
  type MigrateKeyAction,
  type MigrateMode,
  footerFor,
} from "@/features/migrate/lib/migrate-keymap.ts";
import { migrateLines } from "@/features/migrate/lib/migrate-rows.ts";
import type { MigrateStore } from "@/features/migrate/model/migrate-state.ts";
import type { PauseDecision } from "@arch/migrate";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { useTick } from "@/shared/hooks/use-tick.ts";
import { Footer } from "@/shared/ui/footer.tsx";
import { TextLines } from "@/shared/ui/text-lines.tsx";

export type MigrateControls = {
  onPause(isPaused: boolean): void;
  onStopAfter(value: boolean): void;
  onQuit(): void;
  onDecide(decision: PauseDecision): void;
};

type Props = { store: MigrateStore; controls: MigrateControls; now?: () => number };

const TICK_MS = 250;

export const MigrateView = ({ store, controls, now = Date.now }: Props) => {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const { width, height } = useScreen();
  const tick = useTick(TICK_MS);
  const [typing, setTyping] = useState<"hint" | "goal" | null>(null);
  const [text, setText] = useState("");
  const mode: MigrateMode = typing ?? (state.question ? "question" : "run");

  const finishTyping = () => {
    setTyping(null);
    setText("");
  };
  const send = () => {
    const value = text.trim();
    if (value === "") return;
    controls.onDecide(
      typing === "goal" ? { kind: "change", goal: value } : { kind: "retry", hint: value },
    );
    finishTyping();
  };

  const handlers: Cases<"type", MigrateKeyAction, void> = {
    pause: () => {
      store.dispatch({ type: "ui.paused", value: !state.isPaused });
      controls.onPause(!state.isPaused);
    },
    log: () => store.dispatch({ type: "ui.toggle-log" }),
    gate: () => store.dispatch({ type: "ui.toggle-gate" }),
    "stop-after": () => {
      store.dispatch({ type: "ui.stop-after", value: !state.stopAfterTask });
      controls.onStopAfter(!state.stopAfterTask);
    },
    quit: controls.onQuit,
    retry: () => controls.onDecide({ kind: "retry" }),
    "ask-hint": () => setTyping("hint"),
    "ask-goal": () => setTyping("goal"),
    skip: () => controls.onDecide({ kind: "skip" }),
    stop: () => controls.onDecide({ kind: "stop" }),
    type: (action) => setText((current) => current + action.text),
    erase: () => setText((current) => current.slice(0, -1)),
    send,
    back: finishTyping,
    none: ignore,
  };
  useMigrateKeys(mode, (action) => match(action, "type", handlers));

  const lines = migrateLines(state, { width, tick, now: Math.max(now(), state.at) }).slice(
    0,
    Math.max(1, height - 3),
  );
  return (
    <Box flexDirection="column" height={height}>
      <Box flexDirection="column" flexGrow={1}>
        <TextLines lines={lines} />
        {typing && <Text wrap="truncate">{` ${typing}: ${text}▏`}</Text>}
      </Box>
      <Footer text={footerFor(mode)} />
    </Box>
  );
};
