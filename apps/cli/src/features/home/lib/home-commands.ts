import type { GraphCommand } from "@/features/graph/lib/graph-keymap.ts";

export const HOME_COMMANDS: readonly GraphCommand[] = [
  {
    key: "e",
    label: "edit",
    help: "say what to change: see the proposed graph, approve, and the code is migrated in a branch",
    asks: "what should change",
    isInFooter: true,
  },
  {
    key: "u",
    label: "scan",
    help: "update the index (facts) from the code",
    isInFooter: true,
  },
  { key: "w", label: "web", help: "open the graph in the browser", isInFooter: true },
  { key: "p", label: "providers", help: "add, choose or remove agents" },
];
