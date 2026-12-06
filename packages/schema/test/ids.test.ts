import { describe, expect, it } from "vitest";
import { UUID_V7, newId, shortId } from "../src/index.ts";

describe("newId", () => {
  it("makes UUIDv7 ids that sort in creation order", () => {
    const ids = Array.from({ length: 200 }, () => newId());

    for (const id of ids) expect(id).toMatch(UUID_V7);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("encodes the timestamp in the first 48 bits", () => {
    const time = Date.UTC(2030, 0, 1);

    expect(Number.parseInt(newId(time).replaceAll("-", "").slice(0, 12), 16)).toBe(time);
  });

  it("keeps ordering when the clock goes backwards", () => {
    const first = newId(Date.UTC(2031, 0, 1));
    const second = newId(Date.UTC(2020, 0, 1));

    expect(second > first).toBe(true);
  });
});

describe("shortId", () => {
  it("is four hex characters", () => {
    expect(shortId(newId())).toMatch(/^[0-9a-f]{4}$/);
  });
});
