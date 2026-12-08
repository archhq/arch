import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import {
  type ProposalOutcome,
  type ProposeSpecInput,
  createInitHandlers,
  createMcpServer,
} from "../src/index.ts";

const connect = async (onPropose: (input: ProposeSpecInput) => ProposalOutcome) => {
  const handlers = createInitHandlers(onPropose);
  const server = createMcpServer({
    tools: ["propose_spec"],
    call: async (_name, input) => handlers.propose_spec!(input as ProposeSpecInput),
  });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
};

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;

describe("propose_spec", () => {
  it("lists the spec shape so the agent knows what to send", async () => {
    const client = await connect(() => ({ kind: "exhausted" }));

    const [tool] = (await client.listTools()).tools;

    expect(tool).toMatchObject({
      name: "propose_spec",
      inputSchema: { type: "object", required: ["spec"] },
    });
    expect(JSON.stringify(tool?.inputSchema)).toContain("layers");
  });

  it("accepts a valid spec and passes the notes on", async () => {
    const seen: ProposeSpecInput[] = [];
    const client = await connect((input) => {
      seen.push(input);
      return { kind: "accepted", notes: ["1 file belongs to no module."] };
    });

    const reply = await client.callTool({
      name: "propose_spec",
      arguments: { spec: discordPokerSpec, rationale: "why" },
    });

    expect(textOf(reply)).toBe("The spec is accepted. You are done.\n1 file belongs to no module.");
    expect(seen[0]?.spec.modules.poker?.layer).toBe("domain");
  });

  it("returns schema problems and arch's own issues to the agent", async () => {
    const client = await connect(() => ({
      kind: "rejected",
      issues: ['modules.x.layer: unknown layer "y"'],
    }));

    const malformed = await client.callTool({
      name: "propose_spec",
      arguments: { spec: { name: 1 } },
    });
    const rejected = await client.callTool({
      name: "propose_spec",
      arguments: { spec: discordPokerSpec },
    });

    expect(malformed.isError).toBe(true);
    expect(textOf(malformed)).toContain("propose_spec input rejected");
    expect(textOf(rejected)).toBe(
      'The spec is rejected. Fix these and call propose_spec again:\n- modules.x.layer: unknown layer "y"',
    );
  });

  it("tells the agent to stop once the attempts are used up", async () => {
    const client = await connect(() => ({ kind: "exhausted" }));

    const reply = await client.callTool({
      name: "propose_spec",
      arguments: { spec: discordPokerSpec },
    });

    expect(textOf(reply)).toContain("No more attempts are allowed");
  });
});
