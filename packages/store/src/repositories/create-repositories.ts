import type { Db } from "../db/connection.ts";
import { createAttemptsRepository } from "./attempts-repository.ts";
import { createEventsRepository } from "./events-repository.ts";
import { createKvRepository } from "./kv-repository.ts";
import { createMigrationsRepository } from "./migrations-repository.ts";
import { createProposalsRepository } from "./proposals-repository.ts";
import type { Repositories } from "./repositories-types.ts";
import { createRunsRepository } from "./runs-repository.ts";
import { createTasksRepository } from "./tasks-repository.ts";

export const createRepositories = (db: Db): Repositories => ({
  runs: createRunsRepository(db),
  proposals: createProposalsRepository(db),
  migrations: createMigrationsRepository(db),
  tasks: createTasksRepository(db),
  attempts: createAttemptsRepository(db),
  events: createEventsRepository(db),
  kv: createKvRepository(db),
});
