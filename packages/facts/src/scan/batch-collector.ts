import type {
  FactEdge,
  RejectedEdge,
  ReportEdgesInput,
  ReportOutcome,
  ReportedFile,
} from "@arch/schema";
import { splitLines, verifyEdge } from "../evidence/verify-edge.ts";
import type { ScanBatch } from "./plan-batches.ts";

export const NOT_IN_BATCH = "this file is not in your batch";

export type BatchCollector = {
  reported: ReadonlyMap<string, FactEdge[]>;
  latestRejections: ReadonlyMap<string, RejectedEdge[]>;
  allRejected(): RejectedEdge[];
  onReport(input: ReportEdgesInput): ReportOutcome;
};

const edgeKey = (edge: FactEdge): string =>
  JSON.stringify([edge.line, edge.kind, edge.to, edge.text]);

const rejectionKey = (edge: RejectedEdge): string =>
  JSON.stringify([edge.file, edge.line, edge.to, edge.reason]);

export const createBatchCollector = (
  batch: ScanBatch,
  knownFiles: ReadonlySet<string>,
): BatchCollector => {
  const lines = new Map(batch.files.map((file) => [file.path, splitLines(file.content)]));
  const reported = new Map<string, FactEdge[]>();
  const latestRejections = new Map<string, RejectedEdge[]>();
  const rejected = new Map<string, RejectedEdge>();

  const reject = (edge: RejectedEdge): RejectedEdge => {
    rejected.set(rejectionKey(edge), edge);
    return edge;
  };

  const acceptFile = (file: ReportedFile, fileLines: readonly string[]): RejectedEdge[] => {
    const known = new Map((reported.get(file.path) ?? []).map((edge) => [edgeKey(edge), edge]));
    const rejections: RejectedEdge[] = [];
    for (const edge of file.edges) {
      const factEdge = { from: file.path, ...edge };
      const reason = verifyEdge(factEdge, { lines: fileLines, knownFiles });
      if (reason === undefined) known.set(edgeKey(factEdge), factEdge);
      else rejections.push(reject({ file: file.path, line: edge.line, to: edge.to, reason }));
    }
    reported.set(file.path, [...known.values()]);
    latestRejections.set(file.path, rejections);
    return rejections;
  };

  const onReport = (input: ReportEdgesInput): ReportOutcome => {
    const outcome: ReportOutcome = { acceptedFiles: [], acceptedEdges: 0, rejected: [] };
    for (const file of input.files) {
      const fileLines = lines.get(file.path);
      if (fileLines === undefined) {
        outcome.rejected.push(reject({ file: file.path, line: 0, to: "", reason: NOT_IN_BATCH }));
        continue;
      }
      const rejections = acceptFile(file, fileLines);
      outcome.acceptedFiles.push(file.path);
      outcome.acceptedEdges += file.edges.length - rejections.length;
      outcome.rejected.push(...rejections);
    }
    return outcome;
  };

  return { reported, latestRejections, allRejected: () => [...rejected.values()], onReport };
};
