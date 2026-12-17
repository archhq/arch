import { Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { createFixedSpecHandlers } from "../src/index.ts";

describe("createFixedSpecHandlers", () => {
  it("answers get_spec with the spec it was given, without reading a file", async () => {
    const spec = Spec.parse(discordPokerSpec);

    const reply = await createFixedSpecHandlers(spec).get_spec!({});

    expect(JSON.parse(reply.text)).toEqual(spec);
  });
});
