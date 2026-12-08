export type EditDecision =
  | { kind: "apply" }
  | { kind: "diff" }
  | { kind: "change"; feedback: string }
  | { kind: "discard" };

export type EditReviewMode = "review" | "feedback";
