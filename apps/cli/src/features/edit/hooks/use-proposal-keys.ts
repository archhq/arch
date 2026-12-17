import { useInput } from "@/shared/hooks/use-input.ts";
import { type ProposalAction, type ProposalMode, proposalAction } from "../lib/proposal-keymap.ts";

export const useProposalKeys = (
  mode: ProposalMode,
  onAction: (action: ProposalAction) => void,
): void => {
  useInput((input, key) => onAction(proposalAction(mode, input, key)));
};
