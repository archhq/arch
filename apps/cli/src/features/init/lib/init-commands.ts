import type { GraphCommand } from "@/features/graph/lib/graph-keymap.ts";

export const INIT_COMMANDS: readonly GraphCommand[] = [
  {
    key: "a",
    label: "write arch/spec.js",
    help: "write this draft to arch/spec.js",
    isInFooter: true,
  },
  {
    key: "r",
    label: "refine",
    help: "ask the agent to change the draft",
    asks: "what to change",
    isInFooter: true,
  },
];
