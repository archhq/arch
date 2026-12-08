import { dirname, posix } from "node:path";

export type ImportEdge = {
  line: number;
  kind: "import";
  to: string;
  symbols: string[];
  text: string;
};

const IMPORT_PATTERN = /^\s*import\s+(?:type\s+)?(?:\{([^}]*)\}|(\w+))?.*?from\s+"([^"]+)"/;

const symbolsOf = (named: string | undefined, single: string | undefined): string[] =>
  named === undefined
    ? single === undefined
      ? []
      : [single]
    : named
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name !== "");

const targetOf = (file: string, specifier: string): string =>
  specifier.startsWith(".")
    ? posix.normalize(posix.join(dirname(file), specifier))
    : `external:${specifier}`;

export const importEdgesOf = (file: string, content: string): ImportEdge[] =>
  content.split("\n").flatMap((text, index) => {
    const match = IMPORT_PATTERN.exec(text);
    if (!match) return [];
    const [, named, single, specifier] = match;
    return [
      {
        line: index + 1,
        kind: "import" as const,
        to: targetOf(file, specifier!),
        symbols: symbolsOf(named, single),
        text,
      },
    ];
  });
