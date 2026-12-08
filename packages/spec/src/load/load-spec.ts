import { parseSpec } from "../check/parse-spec.ts";
import type { SpecResult } from "../spec-result.ts";
import { type LoadSpecOptions, loadDataModule } from "./load-data-module.ts";

export const loadSpec = async (
  specPath: string,
  options: LoadSpecOptions = {},
): Promise<SpecResult> => {
  const loaded = await loadDataModule({
    path: specPath,
    label: "spec",
    missingMessage: `no spec at ${specPath}; create arch/spec.js or run \`arch init\``,
    ...options,
  });
  return loaded.ok ? parseSpec(loaded.value) : loaded;
};
