import { checkRules } from "@arch/rules";
import { type Facts, Spec, type SpecInput } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { buildGraph } from "../src/index.ts";

export const edge = (from: string, to: string, line = 1) => ({
  from,
  line,
  kind: "import" as const,
  to,
  symbols: [],
  text: `import x from "${to}";`,
});

export const pokerSpec = Spec.parse(discordPokerSpec);

export const pokerFiles = [
  "src/domain/poker/engine.ts",
  "src/app/lobby/lobby.ts",
  "src/app/session/session.ts",
  "src/transport/ws/server.ts",
  "src/transport/discord/activity.ts",
  "src/infra/storage/table-repo.ts",
];

export const factsOf = (edges: ReturnType<typeof edge>[], files = pokerFiles): Facts => ({
  version: 1,
  files: Object.fromEntries(files.map((file) => [file, { hash: `sha256:${"0".repeat(64)}` }])),
  edges,
});

export const pokerEdges = [
  edge("src/app/lobby/lobby.ts", "src/domain/poker/engine.ts"),
  edge("src/app/session/session.ts", "src/domain/poker/engine.ts"),
  edge("src/transport/ws/server.ts", "src/app/session/session.ts"),
];

export const violationEdge = edge(
  "src/domain/poker/engine.ts",
  "src/infra/storage/table-repo.ts",
  3,
);

export const graphOf = (spec: Spec, facts?: Facts) =>
  buildGraph({ spec, ...(facts ? { result: checkRules({ spec, facts, unmapped: "warn" }) } : {}) });

export const specOf = (input: Omit<SpecInput, "name">): Spec =>
  Spec.parse({ name: "test", ...input });
