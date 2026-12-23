<div align="center">

<img src="assets/banner.svg" alt="arch: architecture as data for your codebase" width="100%">

<h3>See your architecture in the terminal, and change it with a prompt.</h3>

arch keeps your architecture as data in one JS file, has the agent CLI you already use report the
real dependencies, and checks the rules without AI. Say what should change, look at the graph as it
will be, approve it, and the code is migrated task by task.

![Node 24+](https://img.shields.io/badge/node-24%2B-339933?logo=node.js&logoColor=white)
![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-blue)
![License MIT](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/macOS%20%7C%20Linux%20%7C%20Windows-lightgrey)

[Quick start](#quick-start) ·
[How it works](#how-it-works) ·
[Install](#install) ·
[Usage](#usage) ·
[The spec](#the-spec) ·
[Migration](#migrating-the-code) ·
[CI](#check-on-every-pull-request)

</div>

---

## Why arch

- **One picture of the code.** Layers, modules and the real dependencies between them, as a graph in
  your terminal, in a browser, or as Mermaid and D2.
- **The engine decides, the agent reports.** An agent reports each dependency with its file and line.
  arch checks that against the source, and plain code checks the rules.
- **You approve before code changes.** You see the graph after the change and the plan of tasks first.
- **Migrated in its own branch.** Tasks run in a separate git worktree. Each one has to pass its
  checks before it is committed.
- **Bring your own agent.** Works with `claude` or `codex`, using the login you already have.
- **Free in CI.** `arch check` needs no AI and no login.

## Quick start

```sh
# 1. install (macOS / Linux; on Windows see Install below. Needs Node 24+, git and a logged-in agent CLI)
git clone --depth 1 git@github.com:archhq/arch.git && bash arch/scripts/install.sh

# 2. in any git repository, open the app
arch
```

The first run walks you through choosing a provider, indexes the code and drafts `arch/spec.js` for you
to review. Then you are on the graph: press `e` and say what should change.

> macOS has its own `/usr/bin/arch`. If you get `arm64` instead of the app, open a new terminal, and run
> `~/.local/bin/arch doctor` to see what is wrong with your `PATH`.

## How it works

```mermaid
flowchart LR
    repo["<b>Your repo</b>"]
    scan["<b>1. Scan</b><br/>agent reports dependencies<br/>(read-only)"]
    check["<b>2. Check</b><br/>arch checks the rules<br/>(no AI)"]
    graph_["<b>3. Look</b><br/>graph, flows, violations"]
    edit["<b>4. Propose</b><br/>your prompt → new graph + plan<br/>approve · refine · discard"]
    migrate["<b>5. Migrate</b><br/>task by task in a branch,<br/>checked after each task"]

    repo --> scan -- "facts with file:line" --> check --> graph_
    graph_ -- "e" --> edit -- "a" --> migrate
    migrate -- "merge" --> repo

    classDef you fill:#1d2a22,stroke:#86efac,color:#86efac
    classDef arch fill:#1f2340,stroke:#a5b4fc,color:#e5e7eb
    classDef agentc fill:#2e2113,stroke:#fb923c,color:#e5e7eb
    class repo you
    class check,graph_ arch
    class scan,edit,migrate agentc
```

1. **Scan.** The agent reads new and changed files and reports what they depend on. arch rejects a
   report that does not match the source and saves the rest to `arch/facts.json`.
2. **Check.** The facts are compared with `arch/spec.js`: layers, contracts and your rules.
3. **Look.** Walk the graph, zoom into a layer or a module, and open the exact line behind an arrow.
4. **Propose.** Describe a change or a problem. The agent proposes a new spec and a plan.
5. **Migrate.** After you approve, the agent changes the code task by task, and arch checks each task.

## Contents

- [Install](#install)
- [Usage](#usage)
- [Changing the architecture](#changing-the-architecture)
- [The spec](#the-spec)
- [Migrating the code](#migrating-the-code)
- [Check on every pull request](#check-on-every-pull-request)
- [Providers and roles](#providers-and-roles)
- [Safety](#safety)
- [Configuration](#configuration)
- [Development](#development)

## Install

### Requirements

| You need                              | Why                                         |
| ------------------------------------- | ------------------------------------------- |
| Node 24+                              | arch runs on Node's built-in `node:sqlite`  |
| git                                   | specs at a revision, worktrees and branches |
| One of `claude` or `codex`, logged in | the agent that scans, proposes and migrates |

### Install (macOS / Linux)

```sh
git clone --depth 1 git@github.com:archhq/arch.git && bash arch/scripts/install.sh
```

The repository is private, so your GitHub account needs access to `archhq/arch`. Setup builds the CLI and
puts the `arch` command in `~/.local/bin`, with no sudo and nothing published to npm. If it adds a folder
to your `PATH`, open a new terminal.

### Install (Windows)

```powershell
git clone --depth 1 git@github.com:archhq/arch.git; powershell -NoProfile -ExecutionPolicy Bypass -File arch\scripts\install.ps1
```

Setup installs into `%LOCALAPPDATA%\arch`. Open a new terminal afterwards.

### Update

From your arch checkout. Your provider settings are kept:

```sh
git pull --ff-only && pnpm install:cli
```

### Uninstall

```sh
npm uninstall --global --prefix "$HOME/.local" @arch/cli
```

<details>
<summary><b>Installer variables</b></summary>

<br>

| Variable              | Default       | Does                                           |
| --------------------- | ------------- | ---------------------------------------------- |
| `ARCH_INSTALL_REPO`   | `archhq/arch` | source repo, as `owner/repo` or a full Git URL |
| `ARCH_INSTALL_REF`    | `main`        | branch or tag to install                       |
| `ARCH_INSTALL_PREFIX` | `~/.local`    | installation directory                         |

</details>

## Usage

Run `arch` with no arguments, inside a git repository, to open the app. It keeps the index fresh and shows
the graph with its violations.

### Keys on the graph

| Key                         | Does                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `←` `↑` `↓` `→` / `h j k l` | move between modules                                          |
| `enter` / `esc`             | zoom into the layer, the module, then its evidence / step out |
| `[` `]` or `tab`            | the layer above or below                                      |
| `e`                         | change the architecture with a prompt                         |
| `u`                         | update the index from the code                                |
| `w`                         | open the graph in the browser                                 |
| `f` `r`                     | flows as sequence diagrams · violations by rule               |
| `p`                         | providers                                                     |
| `/` `?` `q`                 | search · all keys · quit                                      |

Lines: blue is a contract, red dashed a violation, gray dashed is in the spec but not found in the code,
magenta is in the code but not declared.

### Commands

The commands do the same one step at a time, for scripts and CI.

| Command                                                | What it does                                                                                                                | AI  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | --- |
| `arch init`                                            | scan the repository, draft `arch/spec.js`, review it, write it                                                              | yes |
| `arch scan [--all]`                                    | update `arch/facts.json`; only changed files unless `--all`                                                                 | yes |
| `arch check [--json \| --format github]`               | check the spec, the freshness of the facts and the rules (exit 0–3)                                                         | no  |
| `arch view [--flow <name>]`                            | graph, flows and rules screens in the terminal; enter opens `$EDITOR`                                                       | no  |
| `arch view --diff [<ref>]`                             | what changed in arch/spec.js since a git revision (default HEAD): together, before, after                                   | no  |
| `arch view --html [--diff <ref>]`                      | the same as one offline page on 127.0.0.1, with a spec diff to `<ref>`                                                      | no  |
| `arch edit "<prompt>" [--yes [--migrate]]`             | propose a change, see the graph after it and the plan, approve it; comments in the spec are kept                            | yes |
| `arch plan [--print] [--fix]`                          | turn the spec change into a task plan the code can be migrated by; `--fix` also plans the violations the code already has   | yes |
| `arch migrate [--resume [<id>]]`                       | run the plan task by task in a worktree on its own branch; every task is checked and committed                              | yes |
| `arch export mermaid\|d2 [--out <dir>] [--diff <ref>]` | write the module graph and the flows as diagrams (`arch/diagrams`)                                                          | no  |
| `arch doctor`                                          | check Node, git, the `arch` command on PATH (macOS has its own `/usr/bin/arch`), providers, `.arch` ignored, spec and facts | no  |
| `arch providers …`                                     | add, test and choose the agent CLIs arch runs                                                                               | —   |

## Changing the architecture

Press `e` on the graph, or run `arch edit`, and say what you want or what is wrong:

```sh
arch edit "domain must not depend on notify, put a port between them"
```

You get one screen with the agent's reasoning, what changes, the plan of tasks and the graph, with
removed dependencies in red and new ones in green.

| Key         | Does                                                              |
| ----------- | ----------------------------------------------------------------- |
| `a`         | approve: run the plan, then merge the branch back                 |
| `r`         | refine: say what to do differently and get a new proposal         |
| `d`         | switch between before and after together, only before, only after |
| arrows      | move the graph                                                    |
| `esc` / `q` | discard: nothing changes                                          |

- The plan also covers violations that are already in the code, so "fix the violations" is a valid prompt.
- If only the spec has to change, approving writes `arch/spec.js` and runs no migration.

## The spec

`arch/spec.js` is a plain JS module. `arch init` drafts it; edit it by hand or with a prompt.

```js
export default {
  name: "shop",
  layers: { order: ["domain", "application", "infra", "transport"] }, // innermost first
  contracts: {
    Notifier: { methods: ["send"] },
  },
  modules: {
    orders: { layer: "domain", path: "src/domain/orders", provides: ["Notifier"] },
    checkout: { layer: "application", path: "src/app/checkout", deps: ["orders"] },
    email: { layer: "infra", path: "src/infra/email", consumes: ["Notifier"] },
    http: { layer: "transport", path: "src/http", deps: ["checkout"] },
  },
  flows: {
    placeOrder: ["http → checkout: placeOrder", "checkout → orders: create"],
  },
  rules: [
    {
      id: "domain-pure",
      forbid: { from: "domain", to: ["infra", "transport"] },
      why: "testable alone",
    },
    { id: "no-cycles", noCycles: true },
  ],
};
```

An inner layer must not depend on an outer one; that is always checked. Your own rules have one of these
kinds:

| Rule                   | Checks                                                      |
| ---------------------- | ----------------------------------------------------------- |
| `forbid`               | nothing in `from` depends on `to` (layers or modules)       |
| `noCycles`             | modules do not depend on each other in a circle             |
| `maxDeps`              | a module has at most `max` dependencies                     |
| `onlyThroughContracts` | modules use each other through a contract or a declared dep |

## Migrating the code

1. **Plan.** The agent splits the change into tasks with files, rules to satisfy and an order. arch checks
   the plan before it can run.
2. **Run.** arch creates a branch and a worktree in `.arch/worktrees/<id>`, so your working copy is not
   touched while the agent works.
3. **Check each task.** Only the task's files changed, the changed files are scanned again, its rules hold,
   no new violation appeared, and your `validate` commands pass. A passing task is one commit.
4. **Fix or ask.** A failing task goes to the fix agent, up to `migrate.maxAttempts` attempts. Then you
   choose: retry, give a hint, change the goal, skip or stop.
5. **Merge.** When you approved the change on the proposal screen, a finished branch is merged into yours if
   that is a fast-forward. Otherwise the branch is kept for you to merge.

The migration starts from your last commit, so commit your work first. Your own uncommitted `arch/spec.js` or
`arch/facts.json` is saved to `.arch/merge-backup` before the merge.

Stopped halfway? `arch migrate --resume` goes on from the last finished task. The report is in
`.arch/migrations/<id>/report.md`.

Outside a terminal, `arch edit "…" --yes --migrate` runs the same steps without the screen, and the branch
is yours to merge.

## Check on every pull request

`arch check` runs in CI without AI. The repository ships an action that builds arch and annotates the pull
request with every violation. Commit `arch/facts.json` so there are facts to check.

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

Inputs: `working-directory` (default `.`) and `format` (`github`, `text` or `json`). While the repository is
private, the workflow needs read access to `archhq/arch`.

| Exit code | Means                       |
| --------- | --------------------------- |
| `0`       | clean                       |
| `1`       | violations                  |
| `2`       | invalid spec or stale facts |
| `3`       | internal error              |

## Providers and roles

```sh
arch providers                          # list profiles
arch providers add                      # add claude or codex
arch providers test                     # run a short test prompt
arch providers role migrate <name>      # use another profile for one role
```

The roles are `scan`, `edit`, `plan`, `migrate` and `fix`. A role without its own provider uses the default
one. Scans use the profile's `fastModel` when it has one.

> **Cursor.** You can add a `cursor` profile, but arch collects results over MCP and the Cursor CLI gets no
> MCP server per run, so scanning and editing with it do not work yet.

## Safety

| Provider    | Scan, propose, plan                                      | Migrate and fix, in the worktree                                                                  |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Claude Code | only `Read`, `Grep`, `Glob` and the arch MCP tools       | also `Edit`, `Write` and read-only git commands. Your settings and other MCP servers are not used |
| Codex       | `--sandbox read-only`, ephemeral session, no user config | `--sandbox workspace-write`                                                                       |

arch has no server and no account. What leaves your machine is what your agent CLI sends to its provider.
The commands in `migrate.setup` and `validate` are run by arch as they are, so review them like any script.

## Configuration

`arch/arch.config.js`, optional and committed:

```js
export default {
  scan: { include: ["src/**"], exclude: [], concurrency: 4 },
  validate: [{ id: "test", run: "npm test", timeoutSec: 600 }], // after every task
  migrate: { setup: ["npm ci"], maxAttempts: 3 }, // setup runs once in a new worktree
  unmapped: "warn", // or "error": files that belong to no module
};
```

| What                   | Where                                                             | Commit it |
| ---------------------- | ----------------------------------------------------------------- | --------- |
| Architecture           | `arch/spec.js`                                                    | yes       |
| Dependencies found     | `arch/facts.json`                                                 | yes       |
| Project settings       | `arch/arch.config.js`                                             | yes       |
| Runs, plans, worktrees | `.arch/`                                                          | no        |
| Providers              | `providers.json` in your user config folder, or under `ARCH_HOME` | no        |

## Development

Requires Node 24 and pnpm 11.

```sh
pnpm install
pnpm check && pnpm check-types && pnpm test   # lint/format, types, tests
pnpm test:coverage                            # thresholds enforced
pnpm test:live                                # real agent CLIs, opt-in, spends tokens
```

Monorepo (pnpm + Turborepo):

| Package              | Holds                                                   |
| -------------------- | ------------------------------------------------------- |
| `packages/schema`    | zod schemas, inferred types, generated JSON Schema      |
| `packages/spec`      | loading and cross-checking `arch/spec.js`, file mapping |
| `packages/facts`     | scan orchestration, evidence checks, `facts.json`       |
| `packages/rules`     | the rules engine, pure and without AI                   |
| `packages/graph`     | graph model, layer layout, spec diff, exports           |
| `packages/migrate`   | task planning, git worktrees, gates, the migration run  |
| `packages/store`     | SQLite state store, provider settings                   |
| `packages/mcp`       | the MCP server agents talk to                           |
| `packages/providers` | adapters for Claude Code, Codex, Cursor and a fake one  |
| `packages/testkit`   | test helpers                                            |
| `packages/config`    | shared tsconfig                                         |
| `apps/cli`           | the `arch` binary                                       |

The design is in the [specification](https://claude.ai/artifact/JXxAv6CHHnEuxzJEFyhEu4).

## License

MIT. See [LICENSE](LICENSE).
