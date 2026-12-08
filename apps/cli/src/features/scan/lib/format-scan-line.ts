import type { ScanEvent } from "@arch/facts";
import { type Cases, ignore, match } from "@arch/schema";
import { plural } from "@/shared/lib/format.ts";

const SCAN_LINES: Cases<"type", ScanEvent, string | undefined> = {
  "scan-start": (event) =>
    `Scanning ${plural(event.files, "file")} in ${plural(event.batches, "batch", "batches")}`,
  "batch-start": (event) =>
    event.attempt > 1 ? `  retry #${event.batch} ${event.group}` : undefined,
  "batch-done": (event) => {
    const failed = event.failed > 0 ? `, ${event.failed} failed` : "";
    return `  #${event.batch} ${event.group}: ${plural(event.edges, "edge")}${failed}`;
  },
  agent: ignore,
  tokens: ignore,
  "scan-done": ignore,
};

export const formatScanLine = (event: ScanEvent): string | undefined =>
  match(event, "type", SCAN_LINES);
