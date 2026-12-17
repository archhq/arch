import { EventEmitter } from "node:events";
import { stripVTControlCharacters } from "node:util";
import { render } from "ink";
import type { ReactNode } from "react";

export class SizedStdout extends EventEmitter {
  frames: string[] = [];
  readonly columns: number;
  readonly rows: number;
  constructor(columns: number, rows: number) {
    super();
    this.columns = columns;
    this.rows = rows;
  }
  write = (frame: string, callback?: () => void) => {
    this.frames.push(frame);
    callback?.();
    return true;
  };
}

export class TestStdin extends EventEmitter {
  isTTY = true;
  private data: string | null = null;
  write = (data: string) => {
    this.data = data;
    this.emit("readable");
    this.emit("data", data);
  };
  read = () => {
    const { data } = this;
    this.data = null;
    return data;
  };
  setEncoding() {}
  setRawMode() {}
  resume() {}
  pause() {}
  ref() {}
  unref() {}
}

export const renderAt = (node: ReactNode, columns: number, rows: number) => {
  const stdout = new SizedStdout(columns, rows);
  const stdin = new TestStdin();
  const instance = render(node, {
    stdout: stdout as unknown as NodeJS.WriteStream,
    stderr: new SizedStdout(columns, rows) as unknown as NodeJS.WriteStream,
    stdin: stdin as unknown as NodeJS.ReadStream,
    debug: true,
    exitOnCtrlC: false,
    patchConsole: false,
  });
  const lastFrame = () => stripVTControlCharacters(stdout.frames.at(-1) ?? "");
  return { stdin, lastFrame, unmount: () => instance.unmount() };
};

export const trimFrame = (frame: string): string =>
  frame
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n");
