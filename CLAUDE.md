# arch

A CLI that keeps a project's architecture as data. A JS module (`arch/spec.js`) declares layers, modules,
contracts, flows, infra and rules; an AI agent reports the real dependencies as facts with file:line evidence;
plain code checks the rules. The architecture can be changed with a prompt, shown in the terminal, in a
browser and as Mermaid, and then migrated into code task by task, with a check after each task. It runs
Claude Code, Codex or Cursor headlessly and collects results over an MCP server. pnpm + Turborepo monorepo,
Node 24, TypeScript 6 (ESM, strict), Vitest, oxlint/oxfmt, Drizzle on `node:sqlite`. The provider, MCP and store
code started as a copy of crit at commit 70e9346 (the adapters, process handling, the sqlite connection and
settings writer); it has diverged since, so do not expect to merge from crit.

## Commands

- `pnpm check` lint + format check (oxlint, oxfmt); `pnpm fmt` fixes formatting
- `pnpm check-types` type-check every package (turbo); `pnpm test` all tests; `pnpm test:coverage`
- `pnpm test:live` tests that run real agent CLIs (`ARCH_LIVE=1`), never part of `pnpm test`
- `pnpm test:render` renders every exported diagram with mermaid-cli and d2 (`MMDC`, `D2`, and
  `MMDC_PUPPETEER_CONFIG` point at the binaries and a puppeteer config); never part of `pnpm test`
- `pnpm --filter @arch/cli build` build the binary to `apps/cli/dist`
- `pnpm --filter @arch/schema generate` regenerate the JSON Schemas after a schema change

## Rules

Project rules are in `.claude/rules`. Read them before changing code:

@.claude/rules/general/core-standards.mdc
@.claude/rules/general/monorepo-structure.mdc

Always read `.claude/rules/cli/folder-structure.mdc` before touching `apps/cli`. Scoped rules, read when you work in that area:

- `.claude/rules/general/testing.mdc` tests
- `.claude/rules/cli/react-components.mdc`, `.claude/rules/cli/terminal-ui.mdc` Ink components and terminal behaviour
- `.claude/rules/technologies/store-drizzle-sqlite.mdc` `packages/store`
- `.claude/rules/technologies/schema-zod.mdc` `packages/schema`

Skills: `commit-messages` (every commit), `turborepo` (turbo config and CI).

## Hard constraints

- Never run `npm publish`; every package is private.
- Never touch the real arch database or `providers.json` in tests or scripts; use a temp dir (`ARCH_HOME`).
- The engine decides, the agent reports: `spec` and the packages that check rules never call a provider.
- Never print or commit credentials. Commits use `type(scope): subject` (see the commit-messages skill).
- Run `pnpm check`, `pnpm check-types` and `pnpm test` before saying a change is done.
