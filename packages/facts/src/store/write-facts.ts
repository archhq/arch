import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Facts } from "@arch/schema";
import { serializeFacts } from "./serialize-facts.ts";

export const writeFacts = (path: string, facts: Facts): boolean => {
  const text = serializeFacts(facts);
  if (existsSync(path) && readFileSync(path, "utf8") === text) return false;
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, text);
  renameSync(temporary, path);
  return true;
};
