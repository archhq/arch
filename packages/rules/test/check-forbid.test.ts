import { describe, expect, it } from "vitest";
import { factsOf, idsOf, pokerSpec, violationsOf } from "./fixture.ts";

describe("forbid", () => {
  it("forbids a layer from reaching several layers, with the rule's why", () => {
    const spec = pokerSpec({
      rules: [
        {
          id: "domain-pure",
          forbid: { from: "domain", to: ["transport", "infra"] },
          why: "keep it pure",
        },
      ],
    });
    const facts = factsOf([
      { from: "src/domain/poker/a.ts", to: "src/transport/ws/w.ts" },
      { from: "src/domain/poker/a.ts", to: "src/infra/storage/s.ts" },
      { from: "src/app/lobby/l.ts", to: "src/infra/storage/s.ts" },
    ]);

    const forbidden = violationsOf(spec, facts).filter((violation) => violation.kind === "forbid");

    expect(forbidden.map((violation) => violation.id)).toEqual([
      "domain-pure:poker→storage",
      "domain-pure:poker→ws",
    ]);
    expect(forbidden[0]).toMatchObject({
      rule: "domain-pure",
      severity: "error",
      message: "poker depends on storage, which domain-pure forbids",
      why: "keep it pure",
    });
  });

  it("forbids a module from a single module, with a default why", () => {
    const spec = pokerSpec({ rules: [{ id: "no-ws", forbid: { from: "session", to: "ws" } }] });
    const facts = factsOf([{ from: "src/app/session/s.ts", to: "src/transport/ws/w.ts" }]);

    expect(violationsOf(spec, facts).find((violation) => violation.rule === "no-ws")?.why).toBe(
      "session must not depend on ws",
    );
  });

  it("treats an infra node as its hosted modules and its external name", () => {
    const spec = pokerSpec({
      rules: [
        { id: "no-db", forbid: { from: "server", to: "db" } },
        { id: "authoritative-server", forbid: { from: "client", to: "poker" } },
      ],
    });
    const facts = factsOf([
      { from: "src/app/lobby/l.ts", to: "external:db" },
      { from: "src/app/lobby/l.ts", to: "external:express" },
      { from: "src/infra/storage/s.ts", to: "external:db" },
    ]);

    expect(
      idsOf(spec, facts).filter((id) => id.startsWith("no-db") || id.startsWith("authoritative")),
    ).toEqual(["no-db:lobby→external:db"]);
  });
});
