/** Flags whose value may be left out, such as `--diff` (compare with HEAD) or `--diff HEAD~3`. */
export const OPTIONAL_VALUE_FLAGS = ["--diff"] as const;

/**
 * Gives an optional-value flag an explicit empty value when the next word is another flag or
 * missing, so `--diff --html` does not read `--html` as the ref.
 */
export const withOptionalValues = (argv: readonly string[]): string[] =>
  argv.map((word, index) => {
    if (!(OPTIONAL_VALUE_FLAGS as readonly string[]).includes(word)) return word;
    const next = argv[index + 1];
    return next === undefined || next.startsWith("-") ? `${word}=` : word;
  });
