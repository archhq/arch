# arch

Architecture as data for your codebase. Describe layers, modules, contracts, flows and rules in one JS file,
let an AI agent report the real dependencies as facts with evidence, and check the rules without AI. Change the
architecture with a prompt, review it in the terminal, in a browser or as Mermaid, and let arch migrate the code
task by task.

The tool is under construction. The design is in the specification:
https://claude.ai/artifact/JXxAv6CHHnEuxzJEFyhEu4

## Development

Requires Node 24 and pnpm 11.

```sh
pnpm install
pnpm check && pnpm check-types && pnpm test
pnpm test:coverage
```

| Package              | Holds                                                  |
| -------------------- | ------------------------------------------------------ |
| `packages/schema`    | zod schemas, inferred types, generated JSON Schema     |
| `packages/spec`      | loading and cross-checking `arch/spec.js`              |
| `packages/store`     | SQLite state store, provider settings                  |
| `packages/mcp`       | the MCP server agents talk to                          |
| `packages/providers` | adapters for Claude Code, Codex, Cursor and a fake one |
| `packages/testkit`   | test helpers                                           |
| `packages/config`    | shared tsconfig                                        |
| `apps/cli`           | the `arch` binary                                      |

## License

MIT
