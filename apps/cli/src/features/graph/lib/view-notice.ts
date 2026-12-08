import type { FactsRead } from "@arch/facts";
import { plural } from "@/shared/lib/format.ts";

export type Freshness = { changed: string[]; added: string[]; deleted: string[]; isStale: boolean };

export const viewNotice = (
  facts: FactsRead,
  freshness: Freshness | undefined,
): string | undefined => {
  if (facts.kind === "missing")
    return "No arch/facts.json yet: showing the spec only. Run arch scan to see the code.";
  if (facts.kind === "invalid")
    return `arch/facts.json is invalid (${facts.message}): showing the spec only.`;
  if (!freshness?.isStale) return undefined;
  const count = freshness.changed.length + freshness.added.length + freshness.deleted.length;
  return `Facts are stale for ${plural(count, "file")}; run arch scan for the current code.`;
};
