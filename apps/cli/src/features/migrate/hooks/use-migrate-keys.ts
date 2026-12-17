import { useInput } from "@/shared/hooks/use-input.ts";
import {
  type MigrateKeyAction,
  type MigrateMode,
  migrateKeyAction,
} from "../lib/migrate-keymap.ts";

export const useMigrateKeys = (
  mode: MigrateMode,
  onAction: (action: MigrateKeyAction) => void,
): void => {
  useInput((input, key) => onAction(migrateKeyAction(mode, input, key)));
};
