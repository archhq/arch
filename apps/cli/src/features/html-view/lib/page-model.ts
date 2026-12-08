export type PageFlow = {
  name: string;
  svg: string;
  backed: number;
  total: number;
  missing: string[];
};
export type PageViolation = {
  rule: string;
  severity: "error" | "warning";
  message: string;
  evidence: string[];
};
export type PageDiff =
  | {
      kind: "ready";
      ref: string;
      summary: string[];
      together: string;
      before: string;
      after: string;
      isEmpty: boolean;
    }
  | { kind: "unavailable"; ref: string; reason: string };

export type PageModel = {
  title: string;
  notice?: string;
  graphSvg: string;
  violations: PageViolation[];
  flows: PageFlow[];
  diff: PageDiff;
};
