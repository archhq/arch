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

## Usage

Run these inside a git repository; arch keeps its files in `arch/`.

Just run `arch`. In a terminal it is one app: it sets up a provider on the first run, indexes the code and
drafts `arch/spec.js` when there is none (you review the draft), keeps the index fresh, and then shows the
graph with the violations. From the graph: `e` says what you do not like in the setup; the agent proposes a
change and you see the graph as it will be after, with what changed marked. The plan (the tasks that get the code there)
is shown with it, before you decide. Press `a` to approve: the agent rewrites the code task by task in a branch of its own while you watch, and the branch is merged back, so
you land on the graph again with the new spec. `r` asks for a different proposal, `esc` drops it. What already
breaks a rule is planned together with your change, so there is no separate migrate key: to fix violations, say
so with `e`. Also `u` update the index, `w` open the graph in the
browser, `p` providers, `f` flows, `r` rules, `enter` zoom into a layer, a module and its evidence, `?` every key.
The commands below do the same one step at a time, and are what scripts and CI use.

| Command                                                | What it does                                                                                                                | AI  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | --- |
| `arch init`                                            | scan the repository, draft `arch/spec.js`, review it, write it                                                              | yes |
| `arch scan [--all]`                                    | update `arch/facts.json`; only changed files unless `--all`                                                                 | yes |
| `arch check [--json \| --format github]`               | check the spec, the freshness of the facts and the rules (exit 0–3)                                                         | no  |
| `arch view [--flow <name>]`                            | graph, flows and rules screens in the terminal; enter opens `$EDITOR`                                                       | no  |
| `arch view --diff [<ref>]`                             | what changed in arch/spec.js since a git revision (default HEAD): together, before, after                                   | no  |
| `arch view --html [--diff <ref>]`                      | the same as one offline page on 127.0.0.1, with a spec diff to `<ref>`                                                      | no  |
| `arch edit "<prompt>" [--yes [--migrate]]`             | the agent proposes a patch to the spec; review its impact and apply it, comments kept                                       | yes |
| `arch plan [--print] [--fix]`                          | turn the spec change into a task plan the code can be migrated by; `--fix` also plans the violations the code already has   | yes |
| `arch migrate [--resume [<id>]]`                       | run the plan task by task in a worktree on its own branch; every task is checked and committed                              | yes |
| `arch export mermaid\|d2 [--out <dir>] [--diff <ref>]` | write the module graph and the flows as diagrams (`arch/diagrams`)                                                          | no  |
| `arch doctor`                                          | check Node, git, the `arch` command on PATH (macOS has its own `/usr/bin/arch`), providers, `.arch` ignored, spec and facts | no  |
| `arch providers …`                                     | add, test and choose the agent CLIs arch runs                                                                               | —   |

## Migrating the code to a new architecture

1. `arch edit "<what to change>"`, review the graph after the change, then press `a` (approve), or `--yes --migrate`
   outside a terminal. Your `arch/spec.js` is not touched until the branch is merged (the app merges it for you
   when the migration succeeds; outside the app you merge it).
2. arch asks the plan role for tasks (each with files, rules to satisfy, dependencies) and checks the plan
   before it runs. `arch plan` does this step alone; `arch plan --print` shows the prompts.
3. `arch migrate` makes a worktree in `.arch/worktrees/<id>` on its own branch and runs each task with the
   migrate agent. After each task the gates run: only the task's files changed, the facts are rescanned, the
   task's rules hold, no new violation appeared anywhere, and the `validate` commands pass. A failing task goes
   to the fix agent up to `migrate.maxAttempts` times, then asks you: retry (with a hint), change the goal, skip
   or stop. Each passing task is one commit with an `Arch-Task` trailer and an updated `arch/facts.json`.
4. Stopped or interrupted? `arch migrate --resume` goes on from the last task commit. The report is printed
   and saved to `.arch/migrations/<id>/report.md`; merge the branch yourself when you are happy with it.

`migrate.setup` in `arch/arch.config.js` lists commands to run once in a new worktree (for example
`pnpm install`).

## Check on every pull request

`arch check` needs no AI and no login, so it runs in CI. The repository ships a composite action that builds
arch from its own checkout and annotates the pull request with every violation (exit 1 on violations, 2 on an
invalid spec or stale facts). Commit `arch/facts.json` so the check has facts to read.

```yaml
name: arch
on: pull_request
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: archhq/arch@main
```

Inputs: `working-directory` (default `.`) and `format` (`github`, `text` or `json`). The repository is private,
so the workflow's token needs read access to `archhq/arch`.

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
