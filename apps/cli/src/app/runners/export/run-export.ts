import { join, relative, resolve } from "node:path";
import { EXPORT_FORMATS, type ExportFormat, exportFiles } from "@arch/graph";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { plural } from "@/shared/lib/format.ts";
import { writeIfChanged } from "@/shared/lib/write-if-changed.ts";
import { loadGraph } from "@/app/runners/project/load-graph.ts";
import { diffRef, loadSpecDiff } from "@/app/runners/view/load-diff.ts";

export type ExportArgs = { format?: string; out?: string; stdout?: boolean; diff?: string };

const DIAGRAMS_DIR = "diagrams";
const COMMENTS: Record<ExportFormat, string> = { mermaid: "%%", d2: "#" };

const isFormat = (format: string): format is ExportFormat =>
  (EXPORT_FORMATS as readonly string[]).includes(format);

const exportFormat = (format: string | undefined): ExportFormat => {
  if (format !== undefined && isFormat(format)) return format;
  throw new CliError(
    format === undefined ? "arch: name a format" : `arch: unknown format "${format}"`,
    {
      exitCode: EXIT.usage,
      hint: `Use arch export ${EXPORT_FORMATS.join(" or arch export ")}.`,
    },
  );
};

export const runExportCommand = async (ctx: CliContext, args: ExportArgs): Promise<number> => {
  const format = exportFormat(args.format);
  const { paths, spec, graph, notice } = await loadGraph(ctx.cwd);
  if (notice) ctx.err(`${notice}\n`);
  const files =
    args.diff === undefined
      ? exportFiles(graph, format)
      : await (async () => {
          const ref = diffRef(args.diff);
          const views = await loadSpecDiff(paths.root, ref, spec);
          ctx.err(
            `Marking the changes since ${ref}: ${views.lines.length === 0 ? "none" : views.lines.join("; ")}\n`,
          );
          return exportFiles(views.together.graph, format, views.together.styles, graph);
        })();
  if (args.stdout) {
    ctx.out(files.map((file) => `${COMMENTS[format]} ${file.path}\n${file.content}`).join("\n"));
    return EXIT.ok;
  }
  const dir =
    args.out === undefined ? join(paths.archDir, DIAGRAMS_DIR) : resolve(ctx.cwd, args.out);
  let written = 0;
  for (const file of files) {
    const path = join(dir, file.path);
    const changed = writeIfChanged(path, file.content);
    if (changed) written++;
    ctx.out(`${changed ? "wrote    " : "unchanged"} ${relative(ctx.cwd, path) || path}\n`);
  }
  ctx.out(`${plural(written, "file")} written, ${files.length - written} unchanged\n`);
  return EXIT.ok;
};
