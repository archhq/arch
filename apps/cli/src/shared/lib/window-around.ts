export const windowAround = <T>(items: readonly T[], index: number, height: number): T[] => {
  const start = Math.max(0, Math.min(index - Math.floor(height / 2), items.length - height));
  return items.slice(start, start + height);
};
