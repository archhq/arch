export type EditDecision =
  | { kind: "apply" }
  | { kind: "migrate" }
  | { kind: "diff" }
  | { kind: "change"; feedback: string }
  | { kind: "discard" };

export type EditReviewMode = "review" | "feedback";
