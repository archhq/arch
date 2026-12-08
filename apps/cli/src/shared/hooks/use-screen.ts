import { useWindowSize } from "ink";

const FALLBACK_COLUMNS = 80;
const FALLBACK_ROWS = 24;

export type Screen = { width: number; height: number };

export const useScreen = (): Screen => {
  const size = useWindowSize();
  return { width: size.columns || FALLBACK_COLUMNS, height: size.rows || FALLBACK_ROWS };
};
