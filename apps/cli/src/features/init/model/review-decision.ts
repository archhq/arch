export type ReviewDecision =
  | { kind: "write" }
  | { kind: "refine"; feedback: string }
  | { kind: "discard" };
