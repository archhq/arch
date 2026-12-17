import { useInput } from "@/shared/hooks/use-input.ts";
import { diffAction } from "../lib/diff-keymap.ts";
import type { DiffAction } from "../model/diff-state.ts";

export const useDiffKeys = (onAction: (action: DiffAction) => void): void => {
  useInput((input, key) => onAction(diffAction(input, key)));
};
