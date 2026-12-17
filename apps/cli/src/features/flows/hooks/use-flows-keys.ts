import { useInput } from "@/shared/hooks/use-input.ts";
import { type FlowsKeys, flowsAction } from "../lib/flows-keymap.ts";
import type { FlowsAction, FlowsMode } from "../model/flows-state.ts";

export const useFlowsKeys = (
  mode: FlowsMode,
  keys: FlowsKeys,
  onAction: (action: FlowsAction) => void,
): void => {
  useInput((input, key) => onAction(flowsAction(mode, input, key, keys)));
};
