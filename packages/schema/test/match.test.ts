import { describe, expect, it } from "vitest";
import { type Cases, ignore, match } from "../src/index.ts";

type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number }
  | { kind: "dot" };

const AREA: Cases<"kind", Shape, number | undefined> = {
  circle: (shape) => Math.PI * shape.radius ** 2,
  square: (shape) => shape.side ** 2,
  dot: ignore,
};

describe("match", () => {
  it("calls the case named by the discriminant with the narrowed value", () => {
    expect(match({ kind: "square", side: 3 } as Shape, "kind", AREA)).toBe(9);
    expect(match({ kind: "circle", radius: 1 } as Shape, "kind", AREA)).toBe(Math.PI);
    expect(match({ kind: "dot" } as Shape, "kind", AREA)).toBeUndefined();
  });
});
