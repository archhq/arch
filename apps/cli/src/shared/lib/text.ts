const ELLIPSIS = "…";

export const truncate = (text: string, width: number): string => {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  return `${text.slice(0, Math.max(0, width - 1))}${ELLIPSIS}`;
};

export const progressBar = (
  done: number,
  total: number,
  width: number,
  full: string,
  empty: string,
) => {
  const ratio = total === 0 ? 1 : Math.min(1, done / total);
  const filled = Math.round(ratio * width);
  return `${full.repeat(filled)}${empty.repeat(width - filled)}`;
};

export const percent = (done: number, total: number): string =>
  `${total === 0 ? 100 : Math.floor((done / total) * 100)}%`;
