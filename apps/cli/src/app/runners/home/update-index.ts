import { writeFacts } from "@arch/facts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { plural } from "@/shared/lib/format.ts";
import { loadProject } from "@/app/runners/project/load-project.ts";
import { scanWithProgress } from "@/app/runners/scan/run-scan.ts";

export const updateIndex = async (ctx: CliContext): Promise<string> => {
  const project = await loadProject(ctx, { isSpecRequired: false });
  const { facts, report } = await scanWithProgress(ctx, project, {});
  writeFacts(project.paths.factsPath, facts);
  const failed =
    report.failed.length > 0 ? ` · ${plural(report.failed.length, "file")} not scanned` : "";
  return report.scanned === 0 && report.failed.length === 0
    ? "The index is up to date"
    : `Indexed ${plural(report.scanned, "file")}: ${plural(report.edges, "dependency", "dependencies")}${failed}`;
};
