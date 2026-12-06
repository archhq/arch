import { discordPokerSpec } from "@arch/testkit";
import { Spec } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { type SpecIssue, checkSpecReferences, formatSpecIssue } from "../src/index.ts";

const issuesFor = (overrides: Record<string, unknown>): string[] =>
  checkSpecReferences(Spec.parse({ ...discordPokerSpec, ...overrides })).map(formatSpecIssue);

const withModule = (name: string, module: unknown) => ({
  modules: { ...discordPokerSpec.modules, [name]: module },
});

const withRule = (rule: unknown) => ({ rules: [...discordPokerSpec.rules, rule] });

describe("checkSpecReferences", () => {
  it("finds nothing wrong in the discord-poker example", () => {
    const issues: SpecIssue[] = checkSpecReferences(Spec.parse(discordPokerSpec));

    expect(issues).toEqual([]);
  });

  it("names the declared layers when a module uses an unknown one", () => {
    expect(issuesFor(withModule("poker", { layer: "core", path: "src/poker" }))).toEqual([
      'modules.poker.layer: unknown layer "core" (declared: domain, application, transport, infra)',
    ]);
  });

  it("rejects a dependency on an unknown module", () => {
    const module = { layer: "domain", path: "src/x", deps: ["poker", "ghost"] };

    expect(issuesFor(withModule("x", module))).toEqual([
      'modules.x.deps[1]: unknown module "ghost" (declared: poker, lobby, session, ws, discord, storage, x)',
    ]);
  });

  it("rejects a module that depends on itself", () => {
    const module = { layer: "domain", path: "src/x", deps: ["x"] };

    expect(issuesFor(withModule("x", module))).toEqual([
      "modules.x.deps[0]: a module cannot depend on itself",
    ]);
  });

  it("points at the unknown contract in provides and consumes", () => {
    const module = {
      layer: "application",
      path: "src/x",
      provides: ["Nope"],
      consumes: ["GameEngine", "Missing"],
    };

    expect(issuesFor(withModule("x", module))).toEqual([
      'modules.x.provides[0]: unknown contract "Nope" (declared: GameEngine, TableRepo, Realtime)',
      'modules.x.consumes[1]: unknown contract "Missing" (declared: GameEngine, TableRepo, Realtime)',
    ]);
  });

  it("says when nothing is declared", () => {
    const issues = issuesFor({
      contracts: {},
      modules: { a: { layer: "domain", path: "src/a", consumes: ["X"] } },
      flows: {},
      infra: {},
      rules: [],
    });

    expect(issues).toEqual(['modules.a.consumes[0]: unknown contract "X" (none declared)']);
  });

  it("rejects a contract owned by an unknown layer", () => {
    const contracts = {
      ...discordPokerSpec.contracts,
      TableRepo: { owner: "app", methods: ["load"] },
    };

    expect(issuesFor({ contracts })).toEqual([
      'contracts.TableRepo.owner: unknown layer "app" (declared: domain, application, transport, infra)',
    ]);
  });

  it("rejects infra that hosts or is used by an unknown module", () => {
    const infra = {
      server: { hosts: ["ws", "ghost"] },
      db: { kind: "sqlite", usedBy: ["storage", "phantom"] },
    };

    const issues = issuesFor({ infra, flows: {}, rules: [] });

    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(/^infra\.server\.hosts\[1\]: unknown module "ghost"/);
    expect(issues[1]).toMatch(/^infra\.db\.usedBy\[1\]: unknown module "phantom"/);
  });

  it("accepts an infra node as a flow participant and rejects an unknown one", () => {
    const flows = { f: ["client → ws: act", "ws → nobody: act"] };

    const issues = issuesFor({ flows });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(
      /^flows\.f\[1\]: unknown module or infra node "nobody" \(declared: poker,/,
    );
  });

  it("does not accept a layer as a flow participant", () => {
    const issues = issuesFor({ flows: { f: ["domain → ws: act"] } });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^flows\.f\[0\]: unknown module or infra node "domain"/);
  });

  it("accepts a module, a layer or an infra node as a rule target", () => {
    const rules = [
      { id: "a", forbid: { from: "domain", to: ["transport", "client"] } },
      { id: "b", forbid: { from: "session", to: "db" } },
      { id: "c", maxDeps: { max: 3, of: "application" } },
    ];

    expect(issuesFor({ rules })).toEqual([]);
  });

  it("points at the unknown name in a rule target", () => {
    const issues = issuesFor(
      withRule({ id: "x", forbid: { from: "nowhere", to: ["domain", "void"] } }),
    );

    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(
      /^rules\[4\]\.forbid\.from: unknown module, layer or infra node "nowhere"/,
    );
    expect(issues[1]).toMatch(
      /^rules\[4\]\.forbid\.to\[1\]: unknown module, layer or infra node "void"/,
    );
  });

  it("points at a single unknown target without an index", () => {
    const issues = issuesFor(withRule({ id: "x", forbid: { from: "domain", to: "void" } }));

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^rules\[4\]\.forbid\.to: unknown/);
  });

  it("rejects an unknown scope in maxDeps", () => {
    const issues = issuesFor(withRule({ id: "x", maxDeps: { max: 2, of: "void" } }));

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^rules\[4\]\.maxDeps\.of: unknown/);
  });

  it("rejects a module named like an infra node", () => {
    const issues = issuesFor(withModule("client", { layer: "domain", path: "src/client" }));

    expect(issues).toEqual(
      ['"client" is already a module; rules and flows could not tell them apart, rename one'].map(
        (message) => `infra.client: ${message}`,
      ),
    );
  });

  it("rejects a module named like a layer", () => {
    const issues = issuesFor(withModule("infra", { layer: "infra", path: "src/infra" }));

    expect(issues).toEqual([
      'layers.order[3]: "infra" is already a module; rules and flows could not tell them apart, rename one',
    ]);
  });
});
