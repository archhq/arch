import { duration } from "@/shared/lib/format.ts";
import { truncate } from "@/shared/lib/text.ts";
import { theme } from "@/shared/lib/theme.ts";
import type { BusyState } from "../model/busy-state.ts";

export type BusyRow = { key: string; text: string; color?: string };

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;
export const BUSY_FOOTER = "esc cancel";

export const busyRows = (state: BusyState, tick: number, now: number, width: number): BusyRow[] => {
  const frame = SPINNER_FRAMES[tick % SPINNER_FRAMES.length];
  const elapsed = duration(Math.max(0, now - state.startedAt));
  return [
    {
      key: "title",
      text: truncate(`${frame} ${state.title} · ${elapsed}`, width),
      color: theme.accent,
    },
    ...(state.activity === ""
      ? []
      : [{ key: "activity", text: truncate(`  ${state.activity}`, width), color: theme.muted }]),
  ];
};
