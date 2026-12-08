import { Box, Text } from "ink";
import { useSyncExternalStore } from "react";
import { scanProgressRows } from "@/features/scan/lib/scan-progress-rows.ts";
import type { ScanProgressStore } from "@/features/scan/model/scan-progress-state.ts";
import { useScreen } from "@/shared/hooks/use-screen.ts";

type Props = { store: ScanProgressStore };

export const ScanProgressView = ({ store }: Props) => {
  const progress = useSyncExternalStore(store.subscribe, store.getState);
  const { width } = useScreen();
  const rows = scanProgressRows(progress, width);
  return (
    <Box flexDirection="column">
      {rows.map((row) => (
        <Text key={row.key} wrap="truncate" {...(row.color ? { color: row.color } : {})}>
          {row.text}
        </Text>
      ))}
    </Box>
  );
};
