export const discordPokerSpec = {
  name: "discord-poker",
  layers: {
    order: ["domain", "application", "transport", "infra"],
    direction: "inward",
  },
  contracts: {
    GameEngine: {
      methods: ["createTable", "join", "act", "nextHand"],
      events: ["handStarted", "turnChanged", "handFinished"],
    },
    TableRepo: { methods: ["load", "save"] },
    Realtime: { methods: ["broadcast", "sendTo"], events: ["message"] },
  },
  modules: {
    poker: {
      layer: "domain",
      path: "src/domain/poker",
      provides: ["GameEngine"],
      deps: [],
    },
    lobby: {
      layer: "application",
      path: "src/app/lobby",
      consumes: ["GameEngine", "TableRepo"],
    },
    session: {
      layer: "application",
      path: "src/app/session",
      consumes: ["GameEngine", "Realtime"],
    },
    ws: {
      layer: "transport",
      path: "src/transport/ws",
      provides: ["Realtime"],
      consumes: [],
    },
    discord: { layer: "transport", path: "src/transport/discord" },
    storage: {
      layer: "infra",
      path: "src/infra/storage",
      provides: ["TableRepo"],
    },
  },
  flows: {
    playerAction: [
      "client → ws: act(tableId, move)",
      "ws → session: act",
      "session → poker: act",
      "poker → session: turnChanged",
      "session → ws: broadcast(state)",
    ],
  },
  infra: {
    server: { runtime: "node22", hosts: ["ws", "session", "lobby", "poker"] },
    client: { runtime: "discord-activity (iframe)" },
    db: { kind: "sqlite", usedBy: ["storage"] },
  },
  rules: [
    { id: "domain-pure", forbid: { from: "domain", to: ["transport", "infra"] } },
    { id: "no-cycles", noCycles: true },
    { id: "via-contracts", onlyThroughContracts: true },
    {
      id: "authoritative-server",
      forbid: { from: "client", to: "poker" },
      why: "стан гри рахує лише сервер, щоб клієнт не міг підглянути карти",
    },
  ],
};

export const discordPokerFiles = {
  "src/app/session/index.ts":
    "sha256:0000000000000000000000000000000000000000000000000000000000000001",
  "src/app/session/save.ts":
    "sha256:0000000000000000000000000000000000000000000000000000000000000002",
  "src/domain/poker/index.ts":
    "sha256:0000000000000000000000000000000000000000000000000000000000000003",
};
