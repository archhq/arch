import { describe, expect, it } from "vitest";
import { layoutSequence, sequenceToText, stepMarker } from "../src/index.ts";
import { edge, factsOf, graphOf, pokerSpec, specOf } from "./fixtures.ts";

const playerAction = () =>
  graphOf(
    pokerSpec,
    factsOf([
      edge("src/transport/ws/server.ts", "src/app/session/session.ts"),
      edge("src/app/session/session.ts", "src/domain/poker/engine.ts"),
    ]),
  ).flowSteps.playerAction!;

describe("layoutSequence", () => {
  it("draws participants, arrows and a marker for what backs each step", () => {
    const sequence = layoutSequence(playerAction());

    expect(sequence.participants).toEqual(["client", "ws", "session", "poker"]);
    expect(sequence.backed).toBe(5);
    expect(`\n${sequenceToText(sequence)}`).toMatchInlineSnapshot(`
      "
       client                  ws                session         poker
          │                     │                   │              │
          │ act(tableId, move)  │                   │              │
          │────────────────────▶│                   │              │     ⚙ runtime
          │                     │ act               │              │
          │                     │──────────────────▶│              │     ≡ edge
          │                     │                   │ act          │
          │                     │                   │─────────────▶│     ≡ edge · GameEngine
          │                     │                   │ turnChanged  │
          │                     │                   │◀─────────────│     ≡ edge · GameEngine
          │                     │ broadcast(state)  │              │
          │                     │◀──────────────────│              │     ≡ edge · Realtime
          │                     │                   │              │"
    `);
  });

  it("flags a step with no edge, contract or event and does not count it as backed", () => {
    const steps = graphOf(
      specOf({
        layers: { order: ["core"] },
        modules: { a: { layer: "core", path: "src/a" }, b: { layer: "core", path: "src/b" } },
        flows: { ping: ["a → b: ping", "b → b: think"] },
      }),
      factsOf([], ["src/a/x.ts", "src/b/x.ts"]),
    ).flowSteps.ping!;
    const sequence = layoutSequence(steps);
    const arrow = sequence.rows.find((row) => row.key === "arrow-0")!;

    expect(sequence.backed).toBe(0);
    expect(stepMarker(steps[0]!)).toBe("! no edge");
    expect(
      arrow.cells
        .filter((cell) => cell.style === "missing")
        .map((cell) => cell.char)
        .join(""),
    ).toBe("╌╌╌╌╌╌╌╌╌╌▶! no edge");
    expect(`\n${sequenceToText(sequence)}`).toMatchInlineSnapshot(`
      "
       a           b
       │           │
       │ ping      │
       │╌╌╌╌╌╌╌╌╌╌▶│   ! no edge
       │           │ ↺ think
       │           │   ! no edge
       │           │"
    `);
  });

  it("names the contract or event that backs a step", () => {
    const [first, second, third, fourth] = graphOf(pokerSpec).flowSteps.playerAction!;

    expect([first, second, third, fourth].map((step) => stepMarker(step!))).toEqual([
      "⚙ runtime",
      "! no edge",
      "◆ GameEngine",
      "◇ GameEngine event",
    ]);
  });

  it("draws an empty flow as nothing", () => {
    expect(layoutSequence([]).participants).toEqual([]);
  });
});
