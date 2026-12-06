import { styleText } from "node:util";

type Style = Parameters<typeof styleText>[0];

export type Colors = ReturnType<typeof colors>;

export function colors(enabled: boolean) {
  const c = (style: Style) => (s: string) =>
    enabled ? styleText(style, s, { validateStream: false }) : s;
  return {
    bold: c("bold"),
    dim: c("dim"),
    red: c("red"),
    yellow: c("yellow"),
    green: c("green"),
    cyan: c("cyan"),
    magenta: c("magenta"),
    gray: c("gray"),
  };
}
