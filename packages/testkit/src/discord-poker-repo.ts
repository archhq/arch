export const discordPokerConfig = { scan: { include: ["src/**"] } };

export const discordPokerRepo: Record<string, string> = {
  "src/domain/poker/contracts.ts": `export type Move = { kind: "fold" | "call" | "raise"; amount?: number };
export type TableState = { id: string; players: string[]; pot: number; turn: number };

export interface GameEngine {
  createTable(id: string, players: string[]): TableState;
  join(table: TableState, player: string): TableState;
  act(table: TableState, player: string, move: Move): TableState;
  nextHand(table: TableState): TableState;
}

export interface TableRepo {
  load(id: string): Promise<TableState | undefined>;
  save(table: TableState): Promise<void>;
}

export interface Realtime {
  broadcast(tableId: string, state: TableState): void;
  sendTo(player: string, message: string): void;
}
`,
  "src/domain/poker/deck.ts": `const SUITS = ["s", "h", "d", "c"];
const RANKS = "23456789TJQKA".split("");

export const newDeck = (): string[] => SUITS.flatMap((suit) => RANKS.map((rank) => rank + suit));

export const shuffle = (deck: string[], random: () => number): string[] =>
  [...deck].sort(() => random() - 0.5);
`,
  "src/domain/poker/engine.ts": `import type { GameEngine, Move, TableState } from "./contracts.ts";
import { newDeck, shuffle } from "./deck.ts";

export const createEngine = (random: () => number): GameEngine => ({
  createTable: (id, players) => ({ id, players, pot: 0, turn: 0 }),
  join: (table, player) => ({ ...table, players: [...table.players, player] }),
  act: (table: TableState, _player: string, move: Move) => ({
    ...table,
    pot: table.pot + (move.amount ?? 0),
    turn: (table.turn + 1) % table.players.length,
  }),
  nextHand: (table) => {
    shuffle(newDeck(), random);
    return { ...table, pot: 0, turn: 0 };
  },
});
`,
  "src/app/lobby/lobby.ts": `import type { GameEngine, TableRepo } from "../../domain/poker/contracts.ts";

export const createLobby = (engine: GameEngine, tables: TableRepo) => ({
  open: async (id: string, host: string) => {
    const table = engine.createTable(id, [host]);
    await tables.save(table);
    return table;
  },
  join: async (id: string, player: string) => {
    const table = await tables.load(id);
    if (!table) throw new Error("no table " + id);
    const joined = engine.join(table, player);
    await tables.save(joined);
    return joined;
  },
});
`,
  "src/app/session/session.ts": `import type { GameEngine, Move, Realtime, TableState } from "../../domain/poker/contracts.ts";

export const createSession = (engine: GameEngine, realtime: Realtime) => ({
  act: (table: TableState, player: string, move: Move) => {
    const next = engine.act(table, player, move);
    realtime.broadcast(next.id, next);
    return next;
  },
});
`,
  "src/transport/ws/server.ts": `import { WebSocketServer } from "ws";

export const createRealtime = (port: number) => {
  const server = new WebSocketServer({ port });
  return {
    broadcast: (tableId: string, state: unknown) => {
      for (const client of server.clients) client.send(JSON.stringify({ tableId, state }));
    },
    sendTo: (_player: string, message: string) => {
      for (const client of server.clients) client.send(message);
    },
  };
};
`,
  "src/transport/discord/activity.ts": `import { DiscordSDK } from "@discord/embedded-app-sdk";

export const startActivity = async (clientId: string) => {
  const sdk = new DiscordSDK(clientId);
  await sdk.ready();
  return sdk;
};
`,
  "src/infra/storage/table-repo.ts": `import { DatabaseSync } from "node:sqlite";

type StoredTable = { id: string; players: string[]; pot: number; turn: number };

export const createTableRepo = (path: string) => {
  const db = new DatabaseSync(path);
  db.exec("create table if not exists tables (id text primary key, state text)");
  return {
    load: async (id: string) => {
      const row = db.prepare("select state from tables where id = ?").get(id) as { state: string } | undefined;
      return row ? (JSON.parse(row.state) as StoredTable) : undefined;
    },
    save: async (table: StoredTable) => {
      db.prepare("insert or replace into tables values (?, ?)").run(table.id, JSON.stringify(table));
    },
  };
};
`,
  "src/main.ts": `import { createLobby } from "./app/lobby/lobby.ts";
import { createSession } from "./app/session/session.ts";
import { createEngine } from "./domain/poker/engine.ts";
import { createTableRepo } from "./infra/storage/table-repo.ts";
import { createRealtime } from "./transport/ws/server.ts";

const engine = createEngine(Math.random);
export const lobby = createLobby(engine, createTableRepo("poker.db"));
export const session = createSession(engine, createRealtime(8080));
`,
};

export const DELIBERATE_VIOLATION_FILE = "src/domain/poker/engine.ts";

export const withDeliberateViolation = (files: Record<string, string>): Record<string, string> => ({
  ...files,
  [DELIBERATE_VIOLATION_FILE]: files[DELIBERATE_VIOLATION_FILE]!.replace(
    'import { newDeck, shuffle } from "./deck.ts";\n',
    'import { newDeck, shuffle } from "./deck.ts";\nimport { createTableRepo } from "../../infra/storage/table-repo.ts";\n',
  ).replace(
    "  nextHand: (table) => {\n",
    '  nextHand: (table) => {\n    void createTableRepo(":memory:").save(table);\n',
  ),
});
