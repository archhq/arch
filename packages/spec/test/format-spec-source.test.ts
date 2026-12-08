import { discordPokerSpec } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { formatDataSource, loadSpec } from "../src/index.ts";
import { type SpecDir, createSpecDir } from "./spec-dir.ts";

const dirs: SpecDir[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) dir.cleanup();
});

describe("formatDataSource", () => {
  it("writes a spec that loads back to the same data", async () => {
    const dir = createSpecDir(formatDataSource(discordPokerSpec));
    dirs.push(dir);

    const result = await loadSpec(dir.specPath);

    expect(result.ok && result.spec).toMatchObject(discordPokerSpec);
  });

  it("reads like hand-written JS: bare keys, short lists inline, long lists split", () => {
    const source = formatDataSource({
      name: "x",
      "two words": true,
      empty: {},
      none: [],
      skipped: undefined,
      short: ["a", "b"],
      long: Array.from({ length: 12 }, (_, index) => `item-number-${index}`),
      nested: [{ id: 1 }],
    });

    expect(source).toBe(`export default {
  name: "x",
  "two words": true,
  empty: {},
  none: [],
  short: ["a", "b"],
  long: [
${Array.from({ length: 12 }, (_, index) => `    "item-number-${index}",`).join("\n")}
  ],
  nested: [
    {
      id: 1,
    },
  ],
};
`);
  });
});
