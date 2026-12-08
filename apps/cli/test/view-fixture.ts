import { type ArchGraph, buildGraph, layoutGraph, paintLayout } from "@arch/graph";
import { checkRules } from "@arch/rules";
import { type Facts, Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";

const edge = (from: string, to: string, line = 1) => ({
  from,
  line,
  kind: "import" as const,
  to,
  symbols: [],
  text: `import x from "../${to}";`,
});

const files = [
  "src/domain/poker/engine.ts",
  "src/app/lobby/lobby.ts",
  "src/app/session/session.ts",
  "src/transport/ws/server.ts",
  "src/transport/discord/activity.ts",
  "src/infra/storage/table-repo.ts",
];

export const pokerViewFacts: Facts = {
  version: 1,
  files: Object.fromEntries(files.map((file) => [file, { hash: `sha256:${"0".repeat(64)}` }])),
  edges: [
    edge("src/app/lobby/lobby.ts", "src/domain/poker/engine.ts"),
    edge("src/app/session/session.ts", "src/domain/poker/engine.ts"),
    edge("src/domain/poker/engine.ts", "src/infra/storage/table-repo.ts", 3),
  ],
};

export const pokerViewSpec = Spec.parse(discordPokerSpec);

export const pokerView = (facts: Facts | null = pokerViewFacts) => {
  const result = facts ? checkRules({ spec: pokerViewSpec, facts, unmapped: "warn" }) : undefined;
  const graph: ArchGraph = buildGraph({ spec: pokerViewSpec, ...(result ? { result } : {}) });
  const layout = layoutGraph(graph);
  return { graph, layout, cells: paintLayout(layout, graph) };
};
