import { useInput } from "@/shared/hooks/use-input.ts";
import { type GraphKeys, graphAction } from "../lib/graph-keymap.ts";
import type { GraphAction, GraphMode } from "../model/graph-state.ts";

export const useGraphKeys = (
  mode: GraphMode,
  keys: GraphKeys,
  onAction: (action: GraphAction) => void,
): void => {
  useInput((input, key) => onAction(graphAction(mode, input, key, keys)));
};
