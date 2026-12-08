import { Patch, type PatchInput, Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { applyPatch, describeOp, parseSpec } from "../src/index.ts";
import { randomPatch, randomSpec, seeded } from "./patch-generator.ts";

const poker = Spec.parse(discordPokerSpec);
const patchOf = (...ops: PatchInput["ops"]): Patch => Patch.parse({ rationale: "test", ops });
const apply = (...ops: PatchInput["ops"]) => applyPatch(poker, patchOf(...ops));
const issue = (...ops: PatchInput["ops"]) => {
  const result = apply(...ops);
  return result.ok
    ? "applied"
    : result.issues.map((entry) => `${entry.path}: ${entry.message}`).join("\n");
};
const roundTrip = (...ops: PatchInput["ops"]) => {
  const result = apply(...ops);
  if (!result.ok) throw new Error(issue(...ops));
  const back = applyPatch(result.spec, result.inverse);
  return { result, back };
};

describe("applyPatch", () => {
  it("adds a contract and a module, rewires a consumer and moves the dependency behind the contract", () => {
    const { result, back } = roundTrip(
      { op: "addContract", name: "Sessions", methods: ["open"] },
      {
        op: "addModule",
        name: "bots",
        layer: "application",
        path: "src/app/bots",
        consumes: ["GameEngine", "Sessions"],
      },
      { op: "setDeps", module: "session", provides: ["Sessions"] },
    );

    expect(result.spec.modules.bots).toEqual({
      layer: "application",
      path: "src/app/bots",
      deps: [],
      provides: [],
      consumes: ["GameEngine", "Sessions"],
    });
    expect(result.inverse.ops.map((op) => op.op)).toEqual([
      "setDeps",
      "removeModule",
      "removeContract",
    ]);
    expect(result.inverse.rationale).toBe("undo: test");
    expect(back).toEqual({ ok: true, spec: poker, inverse: expect.anything() });
  });

  it("renames a module everywhere it is named, and only the participant names in flow steps", () => {
    const { result, back } = roundTrip({ op: "renameModule", name: "session", newName: "table" });

    expect(result.spec.modules.table).toEqual(poker.modules.session);
    expect(result.spec.modules.session).toBeUndefined();
    expect(result.spec.flows.playerAction).toContain("ws → table: act");
    expect(JSON.stringify(result.spec)).not.toMatch(/"session"|→ session|session →/);
    expect(back.ok && back.spec).toEqual(poker);
  });

  it("refuses to remove a module or contract that is still referenced, and names the references", () => {
    expect(issue({ op: "removeModule", name: "poker" })).toBe(
      'ops[0]: module "poker" is still referenced by infra.server.hosts, flows.playerAction[2], flows.playerAction[3], rules[3] (authoritative-server); change those first in the same patch',
    );
    expect(issue({ op: "removeContract", name: "GameEngine" })).toMatch(
      /^ops\[0\]: contract "GameEngine" is still referenced by modules.poker.provides, modules.lobby.consumes/,
    );
  });

  it("reports a missing target or a taken name at the op that caused it", () => {
    expect(issue({ op: "moveModule", name: "nope", layer: "domain" })).toBe(
      'ops[0]: module "nope" does not exist (modules: poker, lobby, session, ws, discord, storage)',
    );
    expect(
      issue(
        { op: "setPath", name: "ws", path: "a" },
        { op: "addModule", name: "domain", layer: "domain", path: "x" },
      ),
    ).toBe('ops[1]: "domain" is already the name of a layer');
    expect(issue({ op: "renameModule", name: "ws", newName: "poker" })).toBe(
      'ops[0]: "poker" is already the name of a module',
    );
    expect(issue({ op: "addContract", name: "GameEngine" })).toBe(
      'ops[0]: contract "GameEngine" already exists',
    );
    expect(issue({ op: "addFlow", name: "playerAction", steps: ["ws → poker: x"] })).toBe(
      'ops[0]: flow "playerAction" already exists',
    );
    expect(
      issue(
        { op: "addRule", rule: { id: "layers-x", noCycles: true } },
        { op: "addRule", rule: { id: "layers-x", noCycles: true } },
      ),
    ).toBe('ops[1]: rule "layers-x" already exists');
    expect(issue({ op: "removeRule", id: "nope" })).toMatch(
      /^ops\[0\]: rule "nope" does not exist \(rules: /,
    );
    expect(issue({ op: "updateFlow", name: "nope", steps: ["a → b: c"] })).toBe(
      'ops[0]: flow "nope" does not exist (flows: playerAction)',
    );
    expect(issue({ op: "removeInfra", name: "nope" })).toMatch(
      /^ops\[0\]: infra node "nope" does not exist/,
    );
    expect(issue({ op: "updateContract", name: "Nope", methods: [] })).toMatch(
      /^ops\[0\]: contract "Nope" does not exist/,
    );
  });

  it("checks the whole spec after the ops and says so", () => {
    expect(issue({ op: "moveModule", name: "ws", layer: "nowhere" })).toBe(
      'modules.ws.layer: after the patch: unknown layer "nowhere" (declared: domain, application, transport, infra)',
    );
  });

  it("clears and restores contract fields, puts a removed rule back in place, and replaces or removes infra", () => {
    const contract = roundTrip({
      op: "updateContract",
      name: "GameEngine",
      owner: "domain",
      schema: { v: 1 },
      events: ["e"],
    });
    expect(contract.result.spec.contracts.GameEngine).toMatchObject({
      owner: "domain",
      schema: { v: 1 },
      events: ["e"],
    });
    expect(contract.result.inverse.ops[0]).toMatchObject({ owner: null, schema: null });
    expect(contract.back.ok && contract.back.spec).toEqual(poker);

    const firstRule = poker.rules[0]!.id;
    const rule = roundTrip({ op: "removeRule", id: firstRule });
    expect(rule.result.inverse.ops).toEqual([{ op: "addRule", rule: poker.rules[0], at: 0 }]);
    expect(rule.back.ok && rule.back.spec.rules).toEqual(poker.rules);

    const infra = roundTrip({ op: "setInfra", name: "redis", kind: "cache", usedBy: ["session"] });
    expect(infra.result.inverse.ops).toEqual([{ op: "removeInfra", name: "redis" }]);
    expect(infra.back.ok && infra.back.spec).toEqual(poker);
  });

  it("never changes the spec it is given", () => {
    const copy = structuredClone(poker);
    apply(
      { op: "renameModule", name: "poker", newName: "cards" },
      { op: "removeFlow", name: "playerAction" },
    );
    expect(poker).toEqual(copy);
  });
});

describe("applyPatch on random specs and patches", () => {
  it("restores the original spec when the inverse is applied after the patch", () => {
    const failures: string[] = [];
    let applied = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const random = seeded(seed);
      const spec = randomSpec(random);
      const patch = randomPatch(random, spec, 1 + random.int(8));
      if (!patch) continue;
      const result = applyPatch(spec, patch);
      if (!result.ok) {
        failures.push(`seed ${seed}: ${JSON.stringify(result.issues)}`);
        continue;
      }
      applied++;
      const back = applyPatch(result.spec, result.inverse);
      if (!back.ok || JSON.stringify(sorted(back.spec)) !== JSON.stringify(sorted(spec)))
        failures.push(`seed ${seed}: inverse did not restore the spec`);
      if (!parseSpec(result.spec).ok) failures.push(`seed ${seed}: result is invalid`);
    }

    expect(failures).toEqual([]);
    expect(applied).toBeGreaterThan(280);
  });
});

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, inner]) => [key, sorted(inner)]),
        )
      : value;

describe("describeOp", () => {
  it("says what each op does in one line", () => {
    const ops = patchOf(
      { op: "addModule", name: "bots", layer: "application", path: "src/bots" },
      { op: "removeModule", name: "x" },
      { op: "moveModule", name: "x", layer: "domain" },
      { op: "renameModule", name: "x", newName: "y" },
      { op: "setPath", name: "x", path: "src/y" },
      { op: "addContract", name: "C", methods: ["go"], events: ["went"] },
      { op: "updateContract", name: "C", owner: null, methods: [] },
      { op: "removeContract", name: "C" },
      { op: "setDeps", module: "x", deps: [], consumes: ["C"] },
      { op: "addFlow", name: "f", steps: ["a → b: c"] },
      { op: "updateFlow", name: "f", steps: ["a → b: c", "b → a: d"] },
      { op: "removeFlow", name: "f" },
      { op: "addRule", rule: { id: "r", noCycles: true, why: "no loops" } },
      { op: "addRule", rule: { id: "s", noCycles: true } },
      { op: "removeRule", id: "r" },
      { op: "setInfra", name: "db" },
      { op: "removeInfra", name: "db" },
    ).ops.map(describeOp);

    expect(ops).toEqual([
      "add module bots in application at src/bots",
      "remove module x",
      "move module x to domain",
      "rename module x to y",
      "set the path of x to src/y",
      "add contract C (go, went)",
      "change contract C: owner, methods",
      "remove contract C",
      "set deps of x to none; consumes of x to C",
      "add flow f with 1 steps",
      "change flow f to 2 steps",
      "remove flow f",
      "add rule r: no loops",
      "add rule s",
      "remove rule r",
      "set infra node db",
      "remove infra node db",
    ]);
  });
});
