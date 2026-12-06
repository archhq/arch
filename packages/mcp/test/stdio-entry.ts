import { runMcpStdio } from "../src/server/run-mcp-stdio.ts";

await runMcpStdio(process.argv[2]!, process.argv[3]!, "test");
