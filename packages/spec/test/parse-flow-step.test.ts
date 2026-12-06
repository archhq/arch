import { describe, expect, it } from "vitest";
import { parseFlowStep } from "../src/index.ts";

describe("parseFlowStep", () => {
  it("splits a step into sender, receiver and message", () => {
    expect(parseFlowStep("client → ws: act(tableId, move)")).toEqual({
      from: "client",
      to: "ws",
      message: "act(tableId, move)",
    });
  });

  it("accepts an ascii arrow and trims the message", () => {
    expect(parseFlowStep("  ws -> session :  act  ")).toEqual({
      from: "ws",
      to: "session",
      message: "act",
    });
  });

  it.each(["", "ws session: act", "ws → session", "ws → session:"])(
    "returns nothing for %j",
    (step) => {
      expect(parseFlowStep(step)).toBeUndefined();
    },
  );
});
