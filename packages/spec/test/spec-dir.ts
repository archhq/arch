import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export type SpecDir = {
  root: string;
  specPath: string;
  write(relativePath: string, content: string): void;
  cleanup(): void;
};

export const exportDefault = (value: unknown): string =>
  `export default ${JSON.stringify(value, null, 2)};\n`;

export const createSpecDir = (specSource?: string): SpecDir => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "arch-spec-")));
  const write = (relativePath: string, content: string) => {
    const path = join(root, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  if (specSource !== undefined) write("arch/spec.js", specSource);
  return {
    root,
    specPath: join(root, "arch", "spec.js"),
    write,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
};
