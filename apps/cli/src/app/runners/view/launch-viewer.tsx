import type { GraphCommand } from "@/features/graph/lib/graph-keymap.ts";
import type { OpenEditor } from "@/shared/lib/open-editor.ts";
import { type TuiStreams, openTui, suspendScreen } from "@/shared/ui/render-full-screen.tsx";
import type { CommandCall } from "@/views/graph/graph-view.tsx";
import { type ViewerState, ViewerView } from "@/views/viewer/viewer-view.tsx";
import type { ViewData } from "./load-view.ts";

export type ViewerCommands = { title: string; list: readonly GraphCommand[] };

export type ViewerExit = { call: CommandCall; state: ViewerState } | undefined;

export const launchViewer = async (
  data: ViewData,
  initial: ViewerState,
  openEditor: OpenEditor,
  commands?: ViewerCommands,
  streams: TuiStreams = {},
): Promise<ViewerExit> => {
  let state = initial;
  for (;;) {
    let opened: Parameters<OpenEditor>[0] | undefined;
    let called: ViewerExit;
    const tui = openTui(
      <ViewerView
        graph={data.graph}
        layout={data.layout}
        cells={data.cells}
        specSource={data.specSource}
        {...(data.notice ? { notice: data.notice } : {})}
        initial={state}
        {...(commands ? { commands: commands.list, title: commands.title } : {})}
        onCommand={(call, current) => {
          called = { call, state: current };
          tui.close();
        }}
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
    if (called) return called;
    if (opened === undefined) return undefined;
    const target = opened;
    await suspendScreen(async () => openEditor(target));
  }
};
