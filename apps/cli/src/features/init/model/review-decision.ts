export type ReviewDecision =
  | { kind: "write" }
  | { kind: "refine"; feedback: string }
  | { kind: "discard" };

export type ReviewMode = "review" | "feedback";
