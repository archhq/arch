import { useInput } from "@/shared/hooks/use-input.ts";
import { type RulesKeys, rulesAction } from "../lib/rules-keymap.ts";
import type { RulesAction } from "../model/rules-state.ts";

export const useRulesKeys = (keys: RulesKeys, onAction: (action: RulesAction) => void): void => {
  useInput((input, key) => onAction(rulesAction(input, key, keys)));
};
