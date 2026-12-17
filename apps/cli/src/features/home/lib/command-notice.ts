export type FailedCommand = { message: string; hint?: string };

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

export const outputNotice = (output: string): string | undefined => {
  const lines = output
    .split("\n")
    .map(oneLine)
    .filter((line) => line !== "");
  if (lines.length === 0) return undefined;
  return lines.length <= 2 ? lines.join(" · ") : `${lines[0]} · ${lines.at(-1)}`;
};

export const failureNotice = (failure: FailedCommand): string =>
  oneLine(`${failure.message.replace(/^arch: /, "")}${failure.hint ? ` — ${failure.hint}` : ""}`);
