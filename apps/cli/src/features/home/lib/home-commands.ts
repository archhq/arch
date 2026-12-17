import type { GraphCommand } from "@/features/graph/lib/graph-keymap.ts";

export const HOME_COMMANDS: readonly GraphCommand[] = [
  {
    key: "e",
    label: "edit",
    help: "change the architecture with a prompt, review it, apply or migrate",
    asks: "what should change",
    isInFooter: true,
  },
  {
    key: "m",
    label: "migrate",
    help: "move the code to the spec: plan the violations and run the tasks in a branch",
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
