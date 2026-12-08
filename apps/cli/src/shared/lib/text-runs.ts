export type TextRun = { text: string; color?: string; bold?: boolean; inverse?: boolean };
export type TextLine = { key: string; runs: TextRun[] };

const sameLook = (left: TextRun, right: TextRun): boolean =>
  left.color === right.color && left.bold === right.bold && left.inverse === right.inverse;

export const mergeRuns = (runs: readonly TextRun[]): TextRun[] =>
  runs.reduce<TextRun[]>((merged, run) => {
    const last = merged.at(-1);
    if (last && sameLook(last, run))
      merged[merged.length - 1] = { ...last, text: last.text + run.text };
    else merged.push({ ...run });
    return merged;
  }, []);

export const plainLine = (
  key: string,
  text: string,
  look: Omit<TextRun, "text"> = {},
): TextLine => ({
  key,
  runs: [{ text, ...look }],
});
