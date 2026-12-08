import type { GraphState } from "@/features/graph/model/graph-state.ts";
import type { EditorTarget, OpenEditor } from "@/shared/lib/open-editor.ts";
import { type TuiStreams, openTui } from "@/shared/ui/render-full-screen.tsx";
import { GraphView } from "@/views/graph/graph-view.tsx";
import type { ViewData } from "./load-view.ts";

type Exit = { kind: "quit" } | { kind: "open"; target: EditorTarget; state: GraphState };

export const launchViewer = async (
  data: ViewData,
  openEditor: OpenEditor,
  streams: TuiStreams = {},
): Promise<void> => {
  let state: GraphState | undefined;
  for (;;) {
    let exit: Exit = { kind: "quit" };
    const tui = openTui(
      <GraphView
        graph={data.graph}
        layout={data.layout}
        cells={data.cells}
        {...(data.notice ? { notice: data.notice } : {})}
        {...(state ? { initial: state } : {})}
        onOpen={(target, current) => {
          exit = { kind: "open", target, state: current };
          tui.close();
        }}
        onQuit={() => tui.close()}
      />,
      streams,
    );
    await tui.done;
    const chosen = exit as Exit;
    if (chosen.kind === "quit") return;
    openEditor(chosen.target);
    state = chosen.state;
  }
};
