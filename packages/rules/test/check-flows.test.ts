import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { stepEvidence } from "../src/index.ts";
import { factsOf, pokerSpec, violationsOf } from "./fixture.ts";

const spec = pokerSpec({ flows: discordPokerSpec.flows });
const ws = "src/transport/ws/w.ts";
const session = "src/app/session/s.ts";

describe("flows", () => {
  it("marks each step by what backs it", () => {
    const linked = new Set(["ws→session"]);

    expect(stepEvidence(spec, linked, "client → ws: act(tableId, move)")).toEqual({
      kind: "runtime",
    });
    expect(stepEvidence(spec, linked, "ws → session: act")).toEqual({ kind: "edge" });
    expect(stepEvidence(spec, linked, "session → ws: broadcast(state)")).toEqual({
      kind: "edge",
      contract: "Realtime",
    });
    expect(stepEvidence(spec, linked, "poker → session: turnChanged")).toEqual({
      kind: "event",
      contract: "GameEngine",
    });
    expect(stepEvidence(spec, linked, "session → poker: act")).toEqual({
      kind: "contract",
      contract: "GameEngine",
    });
    expect(stepEvidence(spec, linked, "session → poker: cheat")).toEqual({ kind: "missing" });
    expect(stepEvidence(spec, linked, "session → poker: (anything)")).toEqual({ kind: "missing" });
    expect(stepEvidence(spec, linked, "lobby → ws: broadcast")).toEqual({ kind: "missing" });
  });

  it("warns about a step backed by neither an edge nor a contract", () => {
    const flows = violationsOf(spec, factsOf([{ from: ws, to: session }])).filter(
      (violation) => violation.kind === "flows",
    );

    expect(flows).toEqual([]);
    expect(
      violationsOf(spec, factsOf([])).filter((violation) => violation.kind === "flows"),
    ).toEqual([
      {
        id: "flows:playerAction[1]",
        rule: "flows",
        kind: "flows",
        severity: "warning",
        message:
          'step "ws → session: act" of flow playerAction has no edge in the code and no contract that names "act"',
        why: expect.any(String),
        evidence: [{ kind: "spec", path: "flows.playerAction[1]" }],
      },
    ]);
  });
});
