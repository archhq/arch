import { spawnSync } from "node:child_process";
import { basename, isAbsolute, join } from "node:path";

export type EditorTarget = { file: string; line: number };
export type EditorCommand = { command: string; args: string[] };
export type OpenEditor = (target: EditorTarget) => void;

const FALLBACK_EDITOR = "vi";

type ArgStyle = (file: string, line: number) => string[];

const plusLine: ArgStyle = (file, line) => [`+${line}`, file];
const goto: ArgStyle = (file, line) => ["-g", `${file}:${line}`];
const colonLine: ArgStyle = (file, line) => [`${file}:${line}`];
const lineFlag: ArgStyle = (file, line) => ["--line", String(line), file];

const ARG_STYLES: Record<string, ArgStyle> = {
  code: goto,
  "code-insiders": goto,
  codium: goto,
  cursor: goto,
  windsurf: goto,
  subl: colonLine,
  zed: colonLine,
  hx: colonLine,
  idea: lineFlag,
  webstorm: lineFlag,
  pycharm: lineFlag,
  phpstorm: lineFlag,
  goland: lineFlag,
  rubymine: lineFlag,
  clion: lineFlag,
  rider: lineFlag,
};

export const editorOf = (env: NodeJS.ProcessEnv): string =>
  env.VISUAL?.trim() || env.EDITOR?.trim() || FALLBACK_EDITOR;

export const editorCommand = (editor: string, file: string, line: number): EditorCommand => {
  const [command = FALLBACK_EDITOR, ...flags] = editor.split(/\s+/).filter(Boolean);
  const name = basename(command)
    .replace(/\.(exe|cmd|bat)$/i, "")
    .toLowerCase();
  const style = Object.hasOwn(ARG_STYLES, name) ? ARG_STYLES[name]! : plusLine;
  return { command, args: [...flags, ...style(file, Math.max(1, line))] };
};

export const openInEditor = (
  env: NodeJS.ProcessEnv,
  root: string,
  target: EditorTarget,
): number => {
  const file = isAbsolute(target.file) ? target.file : join(root, target.file);
  const { command, args } = editorCommand(editorOf(env), file, target.line);
  return spawnSync(command, args, { stdio: "inherit", cwd: root }).status ?? 1;
};
