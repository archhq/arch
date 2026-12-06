import { FLOW_STEP_PATTERN } from "@arch/schema";

export type FlowStepParts = { from: string; to: string; message: string };

export const parseFlowStep = (step: string): FlowStepParts | undefined => {
  const match = FLOW_STEP_PATTERN.exec(step);
  const [, from, to, message] = match ?? [];
  if (!from || !to || !message) return undefined;
  return { from, to, message: message.trim() };
};
