import type { ReportEdgesInput } from "@arch/schema";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createMcpServer, createScanHandlers, formatReportReply } from "../src/index.ts";

const connect = async (onReport: Parameters<typeof createScanHandlers>[0]) => {
  const handlers = createScanHandlers(onReport);
  const server = createMcpServer({
    tools: ["report_edges"],
    call: async (_name, input) => handlers.report_edges!(input as ReportEdgesInput),
  });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
};

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;

describe("report_edges", () => {
  it("is listed as a writing tool with a files schema", async () => {
    const client = await connect(() => ({ acceptedFiles: [], acceptedEdges: 0, rejected: [] }));

    const { tools } = await client.listTools();

    expect(tools[0]).toMatchObject({
      name: "report_edges",
      annotations: { readOnlyHint: false },
      inputSchema: { type: "object", required: ["files"] },
    });
  });

  it("hands the validated report over and confirms it", async () => {
    const seen: ReportEdgesInput[] = [];
    const client = await connect((input) => {
      seen.push(input);
      return { acceptedFiles: ["a.ts"], acceptedEdges: 1, rejected: [] };
    });

    const reply = await client.callTool({
      name: "report_edges",
      arguments: {
        files: [
          { path: "a.ts", edges: [{ line: 1, kind: "import", to: "b.ts", text: "import './b'" }] },
        ],
      },
    });

    expect(textOf(reply)).toBe("Recorded 1 file(s) with 1 edge(s).");
    expect(seen[0]?.files[0]?.edges[0]).toEqual({
      line: 1,
      kind: "import",
      to: "b.ts",
      symbols: [],
      text: "import './b'",
    });
  });

  it("rejects an edge with a bad kind before it reaches arch", async () => {
    const client = await connect(() => {
      throw new Error("not reached");
    });

    const reply = await client.callTool({
      name: "report_edges",
      arguments: {
        files: [{ path: "a.ts", edges: [{ line: 0, kind: "uses", to: "b", text: "x" }] }],
      },
    });

    expect(reply.isError).toBe(true);
    expect(textOf(reply)).toContain("files[0].edges[0].line");
  });
});

describe("formatReportReply", () => {
  it("lists rejected edges so the agent can fix them", () => {
    const reply = formatReportReply({
      acceptedFiles: ["a.ts"],
      acceptedEdges: 2,
      rejected: [
        { file: "a.ts", line: 4, to: "b.ts", reason: "line 4 reads `x`" },
        { file: "z.ts", line: 0, to: "", reason: "this file is not in your batch" },
      ],
    });

    expect(reply.text).toBe(
      "Recorded 1 file(s) with 2 edge(s).\nRejected 2; fix these and report those files again:\n- a.ts:4 → b.ts: line 4 reads `x`\n- z.ts: this file is not in your batch",
    );
  });
});
