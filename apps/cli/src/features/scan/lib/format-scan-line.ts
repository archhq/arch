import type { ScanEvent } from "@arch/facts";
import { plural } from "@/shared/lib/format.ts";

export const formatScanLine = (event: ScanEvent): string | undefined => {
  switch (event.type) {
    case "scan-start":
      return `Scanning ${plural(event.files, "file")} in ${plural(event.batches, "batch", "batches")}`;
    case "batch-start":
      return event.attempt > 1 ? `  retry #${event.batch} ${event.group}` : undefined;
    case "batch-done": {
      const failed = event.failed > 0 ? `, ${event.failed} failed` : "";
      return `  #${event.batch} ${event.group}: ${plural(event.edges, "edge")}${failed}`;
    }
    case "agent":
    case "tokens":
    case "scan-done":
      return undefined;
  }
};
