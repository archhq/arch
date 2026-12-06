import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/app/index.ts" },
  format: "esm",
  platform: "node",
  target: "node24",
  outDir: "dist",
  clean: true,
  deps: { alwaysBundle: [/^@arch\//], onlyBundle: false },
  banner: { js: "#!/usr/bin/env node" },
  fixedExtension: false,
});
