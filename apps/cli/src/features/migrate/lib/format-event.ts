import { type Cases, ignore, match } from "@arch/schema";
import type { MigrationEvent } from "@arch/migrate";

const LINES: Cases<"type", MigrationEvent, string | undefined> = {
  "migration.started": (event) => `Migrating ${event.tasks} tasks`,
  "task.started": (event) => `▸ ${event.task} attempt ${event.attempt} (${event.role})`,
  "agent.activity": ignore,
  "task.reported": (event) => `  reported: ${event.summary.split("\n")[0]}`,
  "gate.stage": (event) => `  gate ${event.stage}`,
  "gate.result": (event) =>
    event.result.passed
      ? "  ✓ gates passed"
      : event.result.checks
          .filter((check) => !check.ok)
          .map((check) => `  ✗ ${check.name}: ${check.summary}`)
          .join("\n"),
  "task.committed": (event) => `✓ ${event.task} committed ${event.sha.slice(0, 7)}`,
  "task.paused": (event) => `‖ ${event.task} paused`,
  "task.skipped": (event) => `– ${event.task} skipped`,
  "migration.finished": ignore,
};

/** One line (or a few) of progress for a log; undefined for events that only the screen shows. */
export const formatEvent = (event: MigrationEvent): string | undefined =>
  match(event, "type", LINES);
