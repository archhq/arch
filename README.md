# arch

Architecture as data for your codebase. Describe layers, modules, contracts, flows and rules in one JS file,
let an AI agent report the real dependencies as facts with evidence, and check the rules without AI. Change the
architecture with a prompt, review it in the terminal, in a browser or as Mermaid, and let arch migrate the code
task by task.

The tool is under construction. The design is in the specification:
https://claude.ai/artifact/JXxAv6CHHnEuxzJEFyhEu4

## Install

Needs Node 24+, git and a logged-in agent CLI (`claude`, `codex` or `cursor-agent`). The repository is
private, so your GitHub account needs access to `archhq/arch`.

macOS / Linux:

```sh
git clone --depth 1 git@github.com:archhq/arch.git && bash arch/scripts/install.sh
```

Windows (PowerShell):

```powershell
git clone --depth 1 git@github.com:archhq/arch.git; powershell -NoProfile -ExecutionPolicy Bypass -File arch\scripts\install.ps1
```

Setup builds the CLI and installs the `arch` command into `~/.local/bin` (`%LOCALAPPDATA%\arch` on
Windows), with no sudo and nothing published to npm. If it adds a folder to your `PATH`, open a new
terminal. `ARCH_INSTALL_PREFIX`, `ARCH_INSTALL_REPO` and `ARCH_INSTALL_REF` change where it installs and
what it fetches.

Update from your checkout with `git pull --ff-only && pnpm install:cli`; your provider settings are kept.
Uninstall with `npm uninstall --global --prefix "$HOME/.local" @arch/cli`.

## Development

Requires Node 24 and pnpm 11.

```sh
pnpm install
pnpm check && pnpm check-types && pnpm test
pnpm test:coverage
```

| Package              | Holds                                                   |
| -------------------- | ------------------------------------------------------- |
| `packages/schema`    | zod schemas, inferred types, generated JSON Schema      |
| `packages/spec`      | loading and cross-checking `arch/spec.js`, file mapping |
| `packages/facts`     | scan orchestration, evidence checks, `facts.json`       |
| `packages/rules`     | the rules engine, pure and without AI                   |
| `packages/graph`     | graph model, layer layout, spec diff, exports           |
| `packages/store`     | SQLite state store, provider settings                   |
| `packages/mcp`       | the MCP server agents talk to                           |
| `packages/providers` | adapters for Claude Code, Codex, Cursor and a fake one  |
| `packages/testkit`   | test helpers                                            |
| `packages/config`    | shared tsconfig                                         |
| `apps/cli`           | the `arch` binary                                       |

## License

MIT
