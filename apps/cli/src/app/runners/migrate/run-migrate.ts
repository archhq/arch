import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  type MigrationEvent,
  type MigrationPorts,
  type PauseDecision,
  type PauseRequest,
  createRunContext,
  createWorktree,
  finishMigration,
  formatReportMarkdown,
  formatReportText,
  prepareResume,
  runShellCommand,
  runTasks,
} from "@arch/migrate";
import type { ArchConfig, Migration, Spec } from "@arch/schema";
import { findProjectRoot, loadSpec, projectPaths } from "@arch/spec";
import { type SqliteStore, openStore, projectStatePath } from "@arch/store";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { interruptSignal } from "@/shared/lib/interrupt-signal.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { formatEvent } from "@/features/migrate/lib/format-event.ts";
import { loadProjectConfig } from "@/app/runners/project/load-project.ts";
import { migrationDir, stagedSpecPath } from "@/app/runners/plan/plan-record.ts";
import type { MigrateMeta } from "@/features/migrate/model/migrate-state.ts";
import { roleProvider } from "@/app/runners/scan/role-provider.ts";
import { createTaskRunner } from "./task-agent.ts";
import { createWorktreeScan } from "./worktree-scan.ts";

export type MigrateArgs = { resume?: string | true; json?: boolean };

const RESUMABLE = ["running", "paused", "failed"] as const;

const pickMigration = async (store: SqliteStore, args: MigrateArgs): Promise<Migration> => {
  if (typeof args.resume === "string") {
    const migration = await store.migrations.get(args.resume);
    if (!migration) {
      throw new CliError(`arch: no migration ${args.resume}`, {
        hint: "Use the id the report printed, or arch migrate --resume for the latest.",
      });
    }
    return migration;
  }
  const latest = await store.migrations.latest();
  const wanted = args.resume ? RESUMABLE : (["planned"] as const);
  if (latest && (wanted as readonly string[]).includes(latest.status)) return latest;
  throw new CliError(
    args.resume ? "arch: no migration to resume" : "arch: there is no planned migration",
    {
      hint: args.resume
        ? "Start one with arch plan and arch migrate."
        : "Run arch plan first, or arch migrate --resume to go on with one that stopped.",
    },
  );
};

type Screen = {
  onEvent(event: MigrationEvent): void;
  decide(request: PauseRequest): Promise<PauseDecision>;
  waitIfPaused?(): Promise<void>;
  shouldStop?(): boolean;
  close(): Promise<void>;
};

const lineScreen = (ctx: CliContext, migration: Migration): Screen => ({
  onEvent: (event) => {
    const line = formatEvent(event);
    if (line !== undefined) ctx.err(`${line}\n`);
  },
  decide: async (request) => {
    ctx.err(
      `Task ${request.task.key} did not pass after ${request.attempts.length} attempts. Stopping; fix it by hand or change the plan, then run arch migrate --resume ${migration.id}\n`,
    );
    return { kind: "stop" };
  },
  close: async () => {},
});

const openScreen = async (
  ctx: CliContext,
  migration: Migration,
  args: MigrateArgs,
  store: SqliteStore,
  quit: () => void,
  meta: MigrateMeta,
): Promise<Screen> => {
  if (args.json || !ctx.interactive) return lineScreen(ctx, migration);
  const { launchMigrateScreen } = await import("@/app/runners/migrate/launch-migrate.tsx");
  const tasks = await store.tasks.listByMigration(migration.id);
  return launchMigrateScreen({
    tasks: tasks.map((task) => ({
      key: task.key,
      title: task.title,
      status: task.status,
      dependsOn: task.dependsOn,
    })),
    meta,
    onQuit: quit,
    describe: formatEvent,
  });
};

const loadWorktreeSpec = async (worktree: string): Promise<Spec> => {
  const loaded = await loadSpec(join(worktree, "arch", "spec.js"));
  if (!loaded.ok) {
    throw new CliError("arch: arch/spec.js in the migration worktree is invalid", {
      hint: "Run arch plan again.",
    });
  }
  return loaded.spec;
};

const startWorktree = async (
  root: string,
  config: ArchConfig,
  migration: Migration,
  signal: AbortSignal,
): Promise<void> => {
  try {
    await createWorktree({
      root,
      path: migration.worktreePath,
      branch: migration.branch,
      baseSha: migration.baseSha,
      stagedSpec: stagedSpecPath(root, migration.id),
      setup: config.migrate.setup,
      signal,
    });
  } catch (error) {
    throw new CliError(
      `arch: could not prepare the migration worktree: ${(error as Error).message}`,
    );
  }
};

/** `arch migrate`: runs a planned migration in its worktree, or goes on with one that stopped. */
export const runMigrateCommand = async (ctx: CliContext, args: MigrateArgs): Promise<number> => {
  const paths = projectPaths(findProjectRoot(ctx.cwd));
  const config = await loadProjectConfig(paths);
  const store = openStore(projectStatePath(paths.root));
  const interrupt = interruptSignal(ctx);
  let screen: Screen | undefined;
  try {
    const migration = await pickMigration(store, args);
    const isResume = migration.status !== "planned";
    if (!isResume) await startWorktree(paths.root, config, migration, interrupt.signal);
    const spec = await loadWorktreeSpec(migration.worktreePath);
    const profiles = {
      migrate: roleProvider(ctx, "migrate", config),
      fix: roleProvider(ctx, "fix", config),
    };
    const scanProfile = roleProvider(ctx, "scan", config);
    screen = await openScreen(ctx, migration, args, store, interrupt.abort, {
      branch: migration.branch,
      migrateRole: profiles.migrate.name,
      fixRole: profiles.fix.name,
      maxAttempts: config.migrate.maxAttempts,
    });
    const ports: MigrationPorts = {
      runTask: createTaskRunner(ctx, { profiles, spec, unmapped: config.unmapped }),
      scan: createWorktreeScan(ctx, {
        worktree: migration.worktreePath,
        spec,
        config,
        profile: scanProfile,
      }),
      runCommand: runShellCommand,
      decide: screen.decide,
      ...(screen.waitIfPaused ? { waitIfPaused: screen.waitIfPaused } : {}),
      ...(screen.shouldStop ? { shouldStop: screen.shouldStop } : {}),
      onEvent: screen.onEvent,
    };
    const run = createRunContext({
      migration,
      spec,
      config,
      store,
      ports,
      signal: interrupt.signal,
      now: ctx.now,
    });
    const resume = isResume ? await prepareResume({ store, migration, now: ctx.now }) : {};
    const progress = await runTasks(run, resume);
    const report = await finishMigration(run, progress);
    await screen.close();
    screen = undefined;
    const reportPath = join(migrationDir(paths.root, migration.id), "report.md");
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, formatReportMarkdown(report));
    ctx.out(args.json ? `${JSON.stringify(report, null, 2)}\n` : formatReportText(report));
    if (interrupt.signal.aborted) return EXIT.cancelled;
    return report.status === "done" ? EXIT.ok : EXIT.error;
  } finally {
    interrupt.release();
    await screen?.close();
    store.close();
  }
};
