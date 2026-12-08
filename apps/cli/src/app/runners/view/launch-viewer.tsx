import type { OpenEditor } from "@/shared/lib/open-editor.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { type ViewerState, ViewerView } from "@/views/viewer/viewer-view.tsx";
import type { ViewData } from "./load-view.ts";

export const launchViewer = async (
  data: ViewData,
  initial: ViewerState,
  openEditor: OpenEditor,
  streams: TuiStreams = {},
): Promise<void> => {
  let state = initial;
  for (;;) {
    let opened: Parameters<OpenEditor>[0] | undefined;
    const tui = openTui(
      <ViewerView
        graph={data.graph}
        layout={data.layout}
        cells={data.cells}
        specSource={data.specSource}
        {...(data.notice ? { notice: data.notice } : {})}
        initial={state}
        onOpen={(target, current) => {
          opened = target;
          state = current;
          tui.close();
        }}
        onQuit={() => tui.close()}
      />,
      streams,
    );
    await tui.done;
    if (opened === undefined) return;
    openEditor(opened);
  }
};
