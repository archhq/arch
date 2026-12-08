import type { ScanEvent } from "@arch/facts";
import { createScanProgressStore } from "@/features/scan/model/scan-progress-state.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { ScanProgressView } from "@/views/scan/scan-progress-view.tsx";

export type ScanProgressScreen = { onEvent(event: ScanEvent): void; close(): Promise<void> };

export const launchScanProgress = (streams: TuiStreams = {}): ScanProgressScreen => {
  const store = createScanProgressStore();
  const tui = openTui(<ScanProgressView store={store} />, streams);
  return {
    onEvent: store.dispatch,
    close: async () => {
      tui.close();
      await tui.done;
    },
  };
};
