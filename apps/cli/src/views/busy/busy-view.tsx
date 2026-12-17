import { Box, Text } from "ink";
import { useSyncExternalStore } from "react";
import { useBusyKeys } from "@/features/home/hooks/use-busy-keys.ts";
import { BUSY_FOOTER, busyRows } from "@/features/home/lib/busy-rows.ts";
import type { BusyStore } from "@/features/home/model/busy-state.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";
import { useTick } from "@/shared/hooks/use-tick.ts";
import { theme } from "@/shared/lib/theme.ts";

const TICK_MS = 100;

type Props = { store: BusyStore; now: () => number; onCancel: () => void };

export const BusyView = ({ store, now, onCancel }: Props) => {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const tick = useTick(TICK_MS);
  const { width } = useScreen();
  useBusyKeys(onCancel);
  return (
    <Box flexDirection="column">
      {busyRows(state, tick, now(), width).map((row) => (
        <Text key={row.key} wrap="truncate" {...(row.color ? { color: row.color } : {})}>
          {row.text}
        </Text>
      ))}
      <Text color={theme.muted} wrap="truncate">
        {BUSY_FOOTER}
      </Text>
    </Box>
  );
};
