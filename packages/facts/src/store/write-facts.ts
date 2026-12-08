import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Facts } from "@arch/schema";

export const writeFacts = (path: string, facts: Facts): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(facts, null, 2)}\n`);
};
