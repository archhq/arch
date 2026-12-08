import { z } from "zod";
import { RepoPath } from "./names.ts";
import { ProviderName } from "./provider.ts";

export const FACTS_VERSION = 1;

export const Sha256 = z.string().regex(/^sha256:[0-9a-f]{64}$/, "use 'sha256:' and 64 hex digits");
export type Sha256 = z.infer<typeof Sha256>;

export const EdgeKind = z.enum(["import", "call", "event"]);
export type EdgeKind = z.infer<typeof EdgeKind>;

export const FactFile = z.strictObject({ hash: Sha256 });
export type FactFile = z.infer<typeof FactFile>;

export const FactEdge = z.strictObject({
  from: RepoPath,
  line: z.number().int().min(1),
  kind: EdgeKind,
  to: z.string().min(1).max(300),
  symbols: z.array(z.string().min(1).max(100)).default([]),
  text: z.string().min(1).max(500),
});
export type FactEdge = z.infer<typeof FactEdge>;

export const Facts = z
  .strictObject({
    version: z.literal(FACTS_VERSION),
    scannedWith: z
      .strictObject({ provider: ProviderName, model: z.string().min(1).nullable().default(null) })
      .optional(),
    files: z.record(RepoPath, FactFile),
    edges: z.array(FactEdge).default([]),
  })
  .superRefine((facts, ctx) => {
    facts.edges.forEach((edge, index) => {
      if (edge.from in facts.files) return;
      ctx.addIssue({
        code: "custom",
        path: ["edges", index, "from"],
        message: `edge from "${edge.from}", which is missing in files`,
      });
    });
  });
export type Facts = z.infer<typeof Facts>;
export type FactsInput = z.input<typeof Facts>;

export const MAX_REPORTED_FILES = 100;
export const MAX_REPORTED_EDGES = 500;

export const ReportedEdge = FactEdge.omit({ from: true });
export type ReportedEdge = z.infer<typeof ReportedEdge>;

export const ReportedFile = z.strictObject({
  path: RepoPath,
  edges: z.array(ReportedEdge).max(MAX_REPORTED_EDGES).default([]),
});
export type ReportedFile = z.infer<typeof ReportedFile>;

export const ReportEdgesInput = z.strictObject({
  files: z.array(ReportedFile).min(1).max(MAX_REPORTED_FILES),
});
export type ReportEdgesInput = z.infer<typeof ReportEdgesInput>;

export type RejectedEdge = { file: string; line: number; to: string; reason: string };

export type ReportOutcome = {
  acceptedFiles: string[];
  acceptedEdges: number;
  rejected: RejectedEdge[];
};
