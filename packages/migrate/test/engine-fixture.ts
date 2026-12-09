import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readProjectSources } from "@arch/facts";
import { type FixtureRepo, createFixtureRepo, gitTestEnv, importEdgesOf } from "@arch/testkit";
import { ArchConfig, type Facts, type MigrationTask, Spec } from "@arch/schema";
import { openStore, type SqliteStore } from "@arch/store";
import { writeFacts } from "@arch/facts";
import {
  type MigrationEvent,
  type MigrationPorts,
  type PauseDecision,
  type PauseRequest,
  type TaskRunRequest,
  type TaskRunResult,
  createRunContext,
  createWorktree,
} from "../src/index.ts";

export const env = gitTestEnv();

const exportDefault = (value: unknown) => `export default ${JSON.stringify(value, null, 2)};\n`;

const baseSpec = {
  name: "tiny",
  layers: { order: ["app", "infra"], direction: "inward" },
  modules: {
    app: { layer: "app", path: "src/app" },
    infra: { layer: "infra", path: "src/infra" },
  },
};
export const oldSpec = baseSpec;
export const newSpec = {
  ...baseSpec,
  rules: [{ id: "app-no-infra", forbid: { from: "app", to: "infra" }, why: "app talks to ports" }],
};
export const parsedNewSpec = Spec.parse(newSpec);

export const tinyConfig = { scan: { include: ["src/**"] } };

const files = {
  ".gitignore": ".arch\nnode_modules\n",
  "arch/spec.js": exportDefault(oldSpec),
  "arch/arch.config.js": exportDefault(tinyConfig),
  "src/app/a.ts": 'import { db } from "../infra/db.ts";\nexport const a = db;\n',
  "src/app/b.ts": 'import { db } from "../infra/db.ts";\nexport const b = db;\n',
  "src/infra/db.ts": "export const db = 1;\n",
};

export const FIXED_A = "export const a = 1;\n";
export const FIXED_B = "export const b = 2;\n";

/** Reads the files of a tree the way a truthful scan agent would. */
export const truthfulFacts = (root: string): Facts => {
  const sources = readProjectSources(root, ArchConfig.parse(tinyConfig));
  return {
    version: 1,
    scannedWith: { provider: "agent", model: null },
    files: Object.fromEntries(sources.files.map((file) => [file.path, { hash: file.hash }])),
    edges: sources.files.flatMap((file) =>
      importEdgesOf(file.path, file.content).map((edge) => ({ from: file.path, ...edge })),
    ),
  };
};

export type Scripted = {
  runs: ((request: TaskRunRequest) => TaskRunResult | Promise<TaskRunResult>)[];
  decisions: PauseDecision[];
  commands: ((command: string) => { exitCode: number | null; output: string })[];
};

export type Engine = {
  repo: FixtureRepo;
  store: SqliteStore;
  worktree: string;
  events: MigrationEvent[];
  requests: TaskRunRequest[];
  pauses: PauseRequest[];
  controller: AbortController;
  scanFails: { error?: string; crash?: boolean };
  script: Scripted;
  ports: MigrationPorts;
  context(overrides?: {
    maxAttempts?: number;
    validate?: boolean;
  }): ReturnType<typeof createRunContext>;
  tasks(): Promise<MigrationTask[]>;
  migrationId: string;
  cleanup(): void;
};

export const plan = (...tasks: Record<string, unknown>[]) => tasks;

export const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Task ${id}`,
  goal: "stop importing infra",
  ruleIds: ["app-no-infra"],
  resolves: [],
  files: ["src/app/a.ts"],
  dependsOn: [],
  ...extra,
});

export const done = (summary = "did it"): TaskRunResult => ({
  ok: true,
  report: { summary },
  usage: { inputTokens: 10, outputTokens: 5, cachedInputTokens: 0 },
});

export const setUpEngine = async (
  tasks: Record<string, unknown>[],
  script: Partial<Scripted> = {},
): Promise<Engine> => {
  const repo = createFixtureRepo(files);
  writeFacts(join(repo.root, "arch", "facts.json"), truthfulFacts(repo.root));
  repo.commit("facts");
  writeFileSync(join(repo.root, "staged-spec.js"), exportDefault(newSpec));
  const baseSha = repo.git("rev-parse", "HEAD");
  const worktree = join(repo.root, ".arch", "worktrees", "m1");
  await createWorktree({
    root: repo.root,
    path: worktree,
    branch: "arch/migrate-m1",
    baseSha,
    stagedSpec: join(repo.root, "staged-spec.js"),
    setup: [],
    env,
  });
  const store = openStore();
  const migration = await store.migrations.create({
    branch: "arch/migrate-m1",
    worktreePath: worktree,
    baseSha,
  });
  await store.tasks.createMany(
    migration.id,
    tasks.map((entry) => ({ ruleIds: [], resolves: [], dependsOn: [], ...entry })) as never,
  );
  const events: MigrationEvent[] = [];
  const requests: TaskRunRequest[] = [];
  const pauses: PauseRequest[] = [];
  const scanFails: Engine["scanFails"] = {};
  const controller = new AbortController();
  const scripted: Scripted = { runs: [], decisions: [], commands: [], ...script };
  const ports: MigrationPorts = {
    env,
    onEvent: (event) => void events.push(event),
    runTask: async (request) => {
      requests.push(request);
      const next = scripted.runs.shift();
      if (!next) throw new Error("no scripted agent run left");
      return next(request);
    },
    scan: async () => {
      if (scanFails.crash) throw new Error("killed");
      if (scanFails.error) return { ok: false, error: scanFails.error };
      return { ok: true, facts: truthfulFacts(worktree) };
    },
    runCommand: async (command) => {
      const next = scripted.commands.shift();
      return { ...(next ? next(command) : { exitCode: 0, output: "" }), timedOut: false };
    },
    decide: async (request) => {
      pauses.push(request);
      return scripted.decisions.shift() ?? { kind: "stop" };
    },
  };
  return {
    repo,
    store,
    worktree,
    events,
    requests,
    pauses,
    controller,
    scanFails,
    script: scripted,
    ports,
    migrationId: migration.id,
    tasks: () => store.tasks.listByMigration(migration.id),
    context: (overrides = {}) =>
      createRunContext({
        migration,
        spec: parsedNewSpec,
        config: ArchConfig.parse({
          migrate: { maxAttempts: overrides.maxAttempts ?? 2 },
          validate: overrides.validate ? [{ id: "tests", run: "pnpm test" }] : [],
        }),
        store,
        ports,
        signal: controller.signal,
      }),
    cleanup: () => {
      store.close();
      repo.cleanup();
    },
  };
};

export const writeIn = (cwd: string, path: string, content: string) =>
  writeFileSync(join(cwd, path), content);

export const readIn = (cwd: string, path: string) => readFileSync(join(cwd, path), "utf8");
