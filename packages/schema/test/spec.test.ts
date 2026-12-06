import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { FLOW_STEP_PATTERN, Spec, SpecRule } from "../src/index.ts";
import { issuesOf } from "./issues-of.ts";

const withModule = (name: string, module: unknown) => ({
  ...discordPokerSpec,
  modules: { ...discordPokerSpec.modules, [name]: module },
});

const withRules = (...rules: unknown[]) => ({
  ...discordPokerSpec,
  rules: [...discordPokerSpec.rules, ...rules],
});

describe("Spec", () => {
  it("accepts the discord-poker example", () => {
    const spec = Spec.parse(discordPokerSpec);

    expect(spec.name).toBe("discord-poker");
    expect(Object.keys(spec.modules)).toEqual([
      "poker",
      "lobby",
      "session",
      "ws",
      "discord",
      "storage",
    ]);
    expect(spec.rules.map((rule) => rule.id)).toEqual([
      "domain-pure",
      "no-cycles",
      "via-contracts",
      "authoritative-server",
    ]);
  });

  it("fills defaults for omitted lists and sections", () => {
    const spec = Spec.parse({
      name: "tiny",
      layers: { order: ["core"] },
      modules: { a: { layer: "core", path: "src/a" } },
    });

    expect(spec.layers.direction).toBe("inward");
    expect(spec.modules.a).toEqual({
      layer: "core",
      path: "src/a",
      deps: [],
      provides: [],
      consumes: [],
    });
    expect(spec.contracts).toEqual({});
    expect(spec.flows).toEqual({});
    expect(spec.infra).toEqual({});
    expect(spec.rules).toEqual([]);
  });

  it("reports the path of a bad list item", () => {
    const issues = issuesOf(
      Spec,
      withModule("lobby", {
        layer: "application",
        path: "src/app/lobby",
        consumes: ["GameEngine", 42],
      }),
    );

    expect(issues).toEqual([
      "modules.lobby.consumes[1]: Invalid input: expected string, received number",
    ]);
  });

  it("rejects unknown keys so typos do not pass silently", () => {
    const issues = issuesOf(
      Spec,
      withModule("lobby", { layer: "application", path: "src/app/lobby", consum: [] }),
    );

    expect(issues).toEqual(['modules.lobby: Unrecognized key: "consum"']);
  });

  it("rejects a module name with a space", () => {
    const issues = issuesOf(Spec, withModule("bad name", { layer: "domain", path: "src/x" }));

    expect(issues).toEqual(["modules.bad name: Invalid key in record"]);
  });

  it("rejects a layer listed twice", () => {
    const issues = issuesOf(Spec, {
      ...discordPokerSpec,
      layers: { order: ["domain", "application", "domain"] },
    });

    expect(issues).toEqual(['layers.order[2]: duplicate layer "domain"']);
  });

  it.each(["../outside", "/absolute", "C:\\win", "src\\app", "src/../secret"])(
    "rejects the module path %s",
    (path) => {
      const issues = issuesOf(Spec, withModule("x", { layer: "domain", path }));

      expect(issues).toEqual([
        "modules.x.path: use a path relative to the repository, with '/' and no '..'",
      ]);
    },
  );

  it("keeps an explicit contract owner", () => {
    const spec = Spec.parse({
      ...discordPokerSpec,
      contracts: {
        ...discordPokerSpec.contracts,
        TableRepo: { owner: "application", methods: ["load"] },
      },
    });

    expect(spec.contracts.TableRepo?.owner).toBe("application");
  });

  it("rejects a repeated rule id", () => {
    const issues = issuesOf(Spec, withRules({ id: "no-cycles", noCycles: true }));

    expect(issues).toEqual(['rules[4].id: duplicate rule id "no-cycles"']);
  });
});

describe("flow steps", () => {
  it.each(["client → ws: act(tableId, move)", "ws -> session: act", "a→b:m"])(
    "accepts %s",
    (step) => {
      expect(FLOW_STEP_PATTERN.test(step)).toBe(true);
    },
  );

  it("captures the sender, the receiver and the message", () => {
    const match = FLOW_STEP_PATTERN.exec("session → ws: broadcast(state)");

    expect(match?.slice(1)).toEqual(["session", "ws", "broadcast(state)"]);
  });

  it.each(["client ws: act", "client → ws", "→ ws: act", "client → ws:"])("rejects %s", (step) => {
    const issues = issuesOf(Spec, {
      ...discordPokerSpec,
      flows: { broken: [step] },
    });

    expect(issues).toEqual(["flows.broken[0]: use 'from → to: message'"]);
  });

  it("rejects a flow with no steps", () => {
    const issues = issuesOf(Spec, { ...discordPokerSpec, flows: { empty: [] } });

    expect(issues).toEqual(["flows.empty: Too small: expected array to have >=1 items"]);
  });
});

describe("SpecRule", () => {
  it("accepts forbid with one target or a list", () => {
    expect(SpecRule.safeParse({ id: "a", forbid: { from: "domain", to: "infra" } }).success).toBe(
      true,
    );
    expect(
      SpecRule.safeParse({ id: "a", forbid: { from: "domain", to: ["infra", "transport"] } })
        .success,
    ).toBe(true);
  });

  it("accepts maxDeps with and without a scope", () => {
    expect(SpecRule.safeParse({ id: "a", maxDeps: { max: 5 } }).success).toBe(true);
    expect(SpecRule.safeParse({ id: "a", maxDeps: { max: 5, of: "application" } }).success).toBe(
      true,
    );
  });

  it("rejects a rule with no kind", () => {
    expect(issuesOf(SpecRule, { id: "a" })).toEqual([
      "a rule needs one of forbid, noCycles, maxDeps, onlyThroughContracts",
    ]);
  });

  it("rejects a rule with two kinds", () => {
    expect(issuesOf(SpecRule, { id: "a", noCycles: true, onlyThroughContracts: true })).toEqual([
      "a rule has exactly one kind, found noCycles, onlyThroughContracts",
    ]);
  });

  it("rejects noCycles set to false", () => {
    expect(SpecRule.safeParse({ id: "a", noCycles: false }).success).toBe(false);
  });

  it("rejects an empty target list", () => {
    expect(issuesOf(SpecRule, { id: "a", forbid: { from: "domain", to: [] } })).toEqual([
      "forbid.to: Too small: expected array to have >=1 items",
    ]);
  });

  it("rejects a negative maxDeps", () => {
    expect(SpecRule.safeParse({ id: "a", maxDeps: { max: -1 } }).success).toBe(false);
  });
});
