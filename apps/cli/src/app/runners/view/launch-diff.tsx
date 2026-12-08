import type { DiffViews } from "@arch/graph";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { DiffView } from "@/views/diff/diff-view.tsx";

export const launchDiff = async (
  views: DiffViews,
  title: string,
  options: { canQuitBack?: boolean } = {},
  streams: TuiStreams = {},
): Promise<void> => {
  const tui = openTui(
    <DiffView views={views} title={title} {...options} onQuit={() => tui.close()} />,
    streams,
  );
  await tui.done;
};
