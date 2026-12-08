const IDENTIFIER_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const INDENT = "  ";
const MAX_INLINE_WIDTH = 80;

const keyOf = (key: string): string => (IDENTIFIER_KEY.test(key) ? key : JSON.stringify(key));

const formatValue = (value: unknown, depth: number): string => {
  if (Array.isArray(value)) return formatList(value, depth);
  if (value !== null && typeof value === "object")
    return formatObject(value as Record<string, unknown>, depth);
  return JSON.stringify(value);
};

const formatList = (items: readonly unknown[], depth: number): string => {
  if (items.length === 0) return "[]";
  const inline = `[${items.map((item) => formatValue(item, depth + 1)).join(", ")}]`;
  if (!inline.includes("\n") && inline.length + depth * INDENT.length <= MAX_INLINE_WIDTH)
    return inline;
  const inner = INDENT.repeat(depth + 1);
  return `[\n${items.map((item) => `${inner}${formatValue(item, depth + 1)},`).join("\n")}\n${INDENT.repeat(depth)}]`;
};

const formatObject = (object: Record<string, unknown>, depth: number): string => {
  const entries = Object.entries(object).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return "{}";
  const inner = INDENT.repeat(depth + 1);
  const lines = entries.map(
    ([key, value]) => `${inner}${keyOf(key)}: ${formatValue(value, depth + 1)},`,
  );
  return `{\n${lines.join("\n")}\n${INDENT.repeat(depth)}}`;
};

export const formatDataSource = (value: unknown): string =>
  `export default ${formatValue(value, 0)};\n`;
