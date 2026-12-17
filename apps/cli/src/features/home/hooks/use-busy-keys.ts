import { useInput } from "@/shared/hooks/use-input.ts";

export const useBusyKeys = (onCancel: () => void): void => {
  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) onCancel();
  });
};
