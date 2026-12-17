import { diffAction } from "@/features/diff/lib/diff-keymap.ts";
import type { DiffAction } from "@/features/diff/model/diff-state.ts";

export type ProposalKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  leftArrow?: boolean;
  rightArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type ProposalMode = "review" | "feedback";

export type ProposalAction =
  | { type: "approve" }
  | { type: "refine" }
  | { type: "discard" }
  | { type: "view"; action: DiffAction }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "send" }
  | { type: "back" }
  | { type: "none" };

export const PROPOSAL_FOOTER =
  "a approve & apply · r refine · d after/before/together · ←↑↓→ pan · esc discard";
export const PROPOSAL_FEEDBACK_FOOTER = "type what to change · enter send · esc back";

const NONE: ProposalAction = { type: "none" };

const reviewAction = (input: string, key: ProposalKey): ProposalAction => {
  const letter = input.toLowerCase();
  if (key.escape || letter === "q") return { type: "discard" };
  if (letter === "a") return { type: "approve" };
  if (letter === "r") return { type: "refine" };
  const view = diffAction(input, key);
  return view.type === "none" || view.type === "quit" ? NONE : { type: "view", action: view };
};

const feedbackAction = (input: string, key: ProposalKey): ProposalAction => {
  if (key.escape) return { type: "back" };
  if (key.return) return { type: "send" };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return NONE;
  return { type: "type", text: input };
};

export const proposalAction = (
  mode: ProposalMode,
  input: string,
  key: ProposalKey,
): ProposalAction => (mode === "review" ? reviewAction(input, key) : feedbackAction(input, key));
