import { useInput } from "ink";

export const useBusyKeys = (onCancel: () => void): void => {
  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) onCancel();
  });
};
