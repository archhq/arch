import { createBusyStore } from "@/features/home/model/busy-state.ts";
import { openTui } from "@/shared/ui/render-full-screen.tsx";
import { BusyView } from "@/views/busy/busy-view.tsx";

export type BusyScreen = { onActivity(text: string): void; close(): Promise<void> };

export const launchBusy = (title: string, now: () => number, onCancel: () => void): BusyScreen => {
  const store = createBusyStore(title, now());
  const tui = openTui(<BusyView store={store} now={now} onCancel={onCancel} />);
  return {
    onActivity: (text) => store.dispatch({ type: "activity", text }),
    close: async () => {
      tui.close();
      await tui.done;
    },
  };
};
