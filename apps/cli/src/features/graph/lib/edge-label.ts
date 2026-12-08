import type { EdgeStatus, GraphEdge } from "@arch/graph";
import { theme } from "@/shared/lib/theme.ts";

const STATUS_LABELS: Record<EdgeStatus, (edge: GraphEdge) => string> = {
  ok: () => "declared",
  contract: (edge) => `via ${edge.contracts.join(", ")}`,
  undeclared: () => "not declared",
  unbacked: () => "no edge in the code yet",
  violation: (edge) => `breaks ${edge.violations.map((id) => id.split(":")[0]).join(", ")}`,
};

export const STATUS_COLORS: Record<EdgeStatus, string | undefined> = {
  ok: undefined,
  contract: theme.contract,
  undeclared: theme.undeclared,
  unbacked: theme.muted,
  violation: theme.error,
};

export const edgeLabel = (edge: GraphEdge): string => STATUS_LABELS[edge.status](edge);
