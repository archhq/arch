export type EditDecision =
  | { kind: "apply" }
  | { kind: "migrate" }
  | { kind: "approve" }
  | { kind: "change"; feedback: string }
  | { kind: "discard" };
