import type { ScanBatch } from "./plan-batches.ts";

const LINE_NUMBER_WIDTH = 5;

export const SCAN_SYSTEM_PROMPT = `You extract the dependencies of source files for arch, a tool that checks software architecture.
You only report facts; arch checks every fact against the file and drops what does not match.

Report each dependency of a file as an edge:
- line: the 1-based line number where the dependency appears
- kind: "import" (import, require, use, include), "call" (a call into another file or service), or "event" (emits or subscribes to an event, message or topic of another file)
- to: the repository-relative path of the file it points at (resolve relative imports and index files; check with your tools when unsure), or "external:<name>" for anything outside the repository, such as "external:express" or "external:discord-api"
- symbols: the names it uses, if any
- text: that line copied exactly as it is in the file

Do not report a dependency on the file itself, and do not guess: an edge whose text does not match its line is rejected.
Report through the report_edges tool. Report every file you were given, including files with no edges (an empty edges list).`;

const numberLines = (content: string): string =>
  content
    .split("\n")
    .map((line, index) => `${String(index + 1).padStart(LINE_NUMBER_WIDTH)}| ${line}`)
    .join("\n");

const fileBlock = (path: string, content: string): string =>
  `<file path="${path}">\n${numberLines(content)}\n</file>`;

export const buildScanPrompt = (batch: ScanBatch, notes: readonly string[] = []): string => {
  const paths = batch.files.map((file) => `- ${file.path}`).join("\n");
  const blocks = batch.files.map((file) => fileBlock(file.path, file.content)).join("\n\n");
  const extra = notes.length === 0 ? "" : `\n${notes.join("\n")}\n`;
  return `Extract the dependencies of these ${batch.files.length} files (group: ${batch.group}):
${paths}
${extra}
Call report_edges with every file above (you may split them over several calls). Line numbers are shown left of "|" and are not part of the line text.

${blocks}
`;
};
