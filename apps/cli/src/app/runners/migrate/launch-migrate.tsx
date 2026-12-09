import type { Migration } from "@arch/schema";
import type { PauseDecision, PauseRequest, MigrationEvent } from "@arch/migrate";

export type MigrateScreen = {
  onEvent(event: MigrationEvent): void;
  decide(request: PauseRequest): Promise<PauseDecision>;
  close(): Promise<void>;
};

export const launchMigrateScreen = async (_migration: Migration): Promise<MigrateScreen> => {
  throw new Error("the migration screen is not built yet");
};
