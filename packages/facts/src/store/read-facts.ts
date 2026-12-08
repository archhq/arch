import { readFileSync } from "node:fs";
import { Facts, formatIssues } from "@arch/schema";

export type FactsRead =
  | { kind: "ok"; facts: Facts }
  | { kind: "missing" }
  | { kind: "invalid"; message: string };

const MISSING = "ENOENT";

export const parseFactsText = (text: string): FactsRead => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: "invalid", message: `not JSON (${(error as Error).message})` };
  }
  const parsed = Facts.safeParse(data);
  if (parsed.success) return { kind: "ok", facts: parsed.data };
  return { kind: "invalid", message: formatIssues(parsed.error).join("; ") };
};

export const readFacts = (path: string): FactsRead => {
  try {
    return parseFactsText(readFileSync(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === MISSING) return { kind: "missing" };
    throw error;
  }
};
