export type MappingOverlap = { file: string; modules: string[] };

export type FileMapping = {
  moduleOf: Record<string, string>;
  unmapped: string[];
  overlaps: MappingOverlap[];
};

export type Severity = "error" | "warning";

export type MappingReport = {
  unmapped: { files: string[]; severity: Severity };
  overlaps: MappingOverlap[];
  hasErrors: boolean;
};
