import { defineConfig } from "vitest/config";

const strict = { lines: 85, branches: 85, functions: 85, statements: 85 };

export default defineConfig({
  test: {
    projects: [
      "packages/*",
      "apps/*",
      {
        test: {
          name: "live",
          include: ["packages/*/test/live/**/*.live.test.ts", "apps/*/test/live/**/*.live.test.ts"],
          testTimeout: 300_000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.{ts,tsx}", "apps/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/index.ts",
        "**/test/**",
        "**/drizzle/**",
        "**/*.gen.ts",
        "packages/store/src/db/schema.ts",
      ],
      reporter: ["text-summary", "text", "html"],
      thresholds: {
        "packages/schema/src/**": strict,
        "packages/spec/src/**": strict,
        "packages/facts/src/**": strict,
        "packages/rules/src/**": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "packages/graph/src/**": strict,
        "packages/migrate/src/**": strict,
        "packages/store/src/**": strict,
        "packages/mcp/src/**": strict,
        "packages/providers/src/**": strict,
        "apps/cli/src/**": { lines: 70, branches: 70, functions: 70, statements: 70 },
      },
    },
  },
});
