---
name: commit-messages
description: Write commit messages in arch's conventional format, type(scope): subject, with scopes taken from the monorepo's packages. Use when asked for a commit message, to review staged changes, or to commit.
---

# Commit messages

Format: `type(scope): subject`

- **type**: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `style`, `revert`.
- **scope** (optional but preferred): the package or area touched.
  - Packages: `schema`, `spec`, `store`, `mcp`, `providers`, `testkit`, `config`
  - App: `cli` for commands, screens and wiring
  - Cross-cutting: `deps`, `release`, `docs`
  - Several packages for one change: use the one that owns the behaviour; mention the others in the body.
- **subject**: imperative, lower-case, no trailing period, under 72 characters, says what changed for a
  reader of the log (`fix(spec): reject a spec that reads files outside arch/`), not how.

## Examples

- `feat(spec): validate flow participants against the declared modules`
- `fix(providers): stop the agent process tree on Windows when the run is aborted`
- `refactor(cli): split the providers command into parse and run`
- `test(providers): cover the Models API fallback`
- `build(deps): bump drizzle-orm`

## How to write one

1. Read `git diff --staged` (or `git diff` if nothing is staged) and `git status`.
2. One commit is one logical change. If the diff mixes a refactor and a behaviour change, say so and suggest
   splitting it rather than writing "and".
3. Pick the type from the intent, the scope from the paths, then write the subject.
4. Add a body only when the why is not obvious: wrap at 100, explain the cause and the decision, not the diff.
5. Run `pnpm check` first when asked to commit; the pre-commit hook runs oxlint and oxfmt on staged files.

## Trailer

Commits made by Claude end with a blank line and the `Co-Authored-By: <model> <noreply@anthropic.com>` line
for the model that wrote them (the exact line is given in the session's attribution instructions; never
copy it from an older commit).

Never add a Cursor trailer. Never `--no-verify`. Never push or amend unless asked.
