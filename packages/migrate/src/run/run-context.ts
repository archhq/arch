import {
  type ArchConfig,
  type Migration,
  type Spec,
  type TokenUsage,
  addUsage,
  emptyUsage,
} from "@arch/schema";
import type { MigrationEvent, MigrationPorts, MigrationStore } from "./types.ts";

export type RunContext = {
  migration: Migration;
  /** The spec the code is moving to. */
  spec: Spec;
  config: Pick<ArchConfig, "migrate" | "validate" | "unmapped" | "scan">;
  store: MigrationStore;
  ports: MigrationPorts;
  signal: AbortSignal;
  now(): number;
  emit(event: MigrationEvent): Promise<void>;
  usage(): TokenUsage;
  addUsage(usage: Partial<TokenUsage>): void;
};

export type RunContextInput = Pick<
  RunContext,
  "migration" | "spec" | "config" | "store" | "ports" | "signal"
> & { now?: () => number };

export const createRunContext = (input: RunContextInput): RunContext => {
  let total = emptyUsage();
  return {
    ...input,
    now: input.now ?? Date.now,
    emit: async (event) => {
      await input.store.events.append({ migrationId: input.migration.id }, event.type, event);
      input.ports.onEvent?.(event);
    },
    usage: () => total,
    addUsage: (usage) => {
      total = addUsage(total, usage);
    },
  };
};
