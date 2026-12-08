import type { MappingReport, Violation } from "@arch/schema";

export const MAPPING_RULE = "mapping";

export const checkMapping = (report: MappingReport): Violation[] => {
  const unmapped: Violation[] =
    report.unmapped.files.length === 0
      ? []
      : [
          {
            id: `${MAPPING_RULE}:unmapped`,
            rule: MAPPING_RULE,
            kind: "mapping",
            severity: report.unmapped.severity,
            message: `${report.unmapped.files.length} file(s) belong to no module`,
            why: "a file outside every module escapes every rule; add it to a module path or exclude it from the scan",
            evidence: report.unmapped.files.map((file) => ({ kind: "file", file })),
          },
        ];
  const overlaps: Violation[] = report.overlaps.map((overlap) => ({
    id: `${MAPPING_RULE}:overlap:${overlap.file}`,
    rule: MAPPING_RULE,
    kind: "mapping",
    severity: "error",
    message: `${overlap.file} belongs to ${overlap.modules.length} modules: ${overlap.modules.join(", ")}`,
    why: "a file must belong to exactly one module; make the module paths disjoint",
    evidence: [
      { kind: "file", file: overlap.file },
      ...overlap.modules.map((module) => ({
        kind: "spec" as const,
        path: `modules.${module}.path`,
      })),
    ],
  }));
  return [...unmapped, ...overlaps];
};
