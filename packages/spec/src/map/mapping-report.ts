import type { ArchConfig, FileMapping, MappingReport, Severity } from "@arch/schema";

const SEVERITY_OF_SETTING: Record<ArchConfig["unmapped"], Severity> = {
  warn: "warning",
  error: "error",
};

export const mappingReport = (
  mapping: FileMapping,
  unmapped: ArchConfig["unmapped"],
): MappingReport => {
  const severity = SEVERITY_OF_SETTING[unmapped];
  return {
    unmapped: { files: mapping.unmapped, severity },
    overlaps: mapping.overlaps,
    hasErrors: mapping.overlaps.length > 0 || (severity === "error" && mapping.unmapped.length > 0),
  };
};
