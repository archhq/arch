import { describe, expect, it } from "vitest";
import { exportFiles, flowD2, flowMermaid, moduleD2, moduleMermaid, safeId } from "../src/index.ts";
import {
  edge,
  factsOf,
  graphOf,
  pokerEdges,
  pokerSpec,
  specOf,
  violationEdge,
} from "./fixtures.ts";

const graph = graphOf(pokerSpec, factsOf([...pokerEdges, violationEdge]));

describe("Mermaid export", () => {
  it("draws layers as subgraphs, outermost first, and styles violations and contracts", () => {
    expect(moduleMermaid(graph)).toMatchInlineSnapshot(`
      "flowchart TB
        subgraph l_infra["infra"]
          m_storage["storage"]
        end
        subgraph l_transport["transport"]
          m_ws["ws"]
          m_discord["discord"]
        end
        subgraph l_application["application"]
          m_lobby["lobby"]
          m_session["session"]
        end
        subgraph l_domain["domain"]
          m_poker["poker"]
        end
        m_lobby -->|"GameEngine"| m_poker
        m_lobby -.->|"TableRepo"| m_storage
        m_poker -.->|"domain-pure, layers, via-contracts"| m_storage
        m_session -->|"GameEngine"| m_poker
        m_session -.->|"Realtime"| m_ws
        m_ws -.->|"via-contracts"| m_session
        linkStyle 0 stroke:#2f6fdb
        linkStyle 1 stroke:#999999
        linkStyle 2 stroke:#d0312d,stroke-width:2px
        linkStyle 3 stroke:#2f6fdb
        linkStyle 4 stroke:#999999
        linkStyle 5 stroke:#d0312d,stroke-width:2px
      "
    `);
  });

  it("draws a flow as a sequenceDiagram with the evidence of each step", () => {
    expect(flowMermaid(graph, "playerAction")).toMatchInlineSnapshot(`
      "sequenceDiagram
        actor client as client
        participant ws as ws
        participant session as session
        participant poker as poker
        client->>ws: act(tableId, move) [⚙ runtime]
        ws->>session: act [≡ edge]
        session->>poker: act [≡ edge · GameEngine]
        poker->>session: turnChanged [≡ edge · GameEngine]
        session->>ws: broadcast(state) [≡ edge · Realtime]
      "
    `);
  });
});

describe("D2 export", () => {
  it("nests modules in layer containers and styles the edges", () => {
    expect(moduleD2(graph)).toMatchInlineSnapshot(`
      "direction: down
      infra {
        label: "infra"
        storage: "storage"
      }
      transport {
        label: "transport"
        ws: "ws"
        discord: "discord"
      }
      application {
        label: "application"
        lobby: "lobby"
        session: "session"
      }
      domain {
        label: "domain"
        poker: "poker"
      }
      application.lobby -> domain.poker: "GameEngine" {
        style.stroke: "#2f6fdb"
      }
      application.lobby -> infra.storage: "TableRepo" {
        style.stroke: "#999999"
        style.stroke-dash: 3
      }
      domain.poker -> infra.storage: "domain-pure, layers, via-contracts" {
        style.stroke: "#d0312d"
        style.stroke-dash: 3
        style.stroke-width: 3
      }
      application.session -> domain.poker: "GameEngine" {
        style.stroke: "#2f6fdb"
      }
      application.session -> transport.ws: "Realtime" {
        style.stroke: "#999999"
        style.stroke-dash: 3
      }
      transport.ws -> application.session: "via-contracts" {
        style.stroke: "#d0312d"
        style.stroke-dash: 3
        style.stroke-width: 3
      }
      "
    `);
  });

  it("draws a flow as a sequence_diagram", () => {
    expect(flowD2(graph, "playerAction")).toMatchInlineSnapshot(`
      "playerAction {
        label: "playerAction"
        shape: sequence_diagram
        client: "client"
        ws: "ws"
        session: "session"
        poker: "poker"
        client -> ws: "act(tableId, move) [⚙ runtime]"
        ws -> session: "act [≡ edge]"
        session -> poker: "act [≡ edge · GameEngine]"
        poker -> session: "turnChanged [≡ edge · GameEngine]"
        session -> ws: "broadcast(state) [≡ edge · Realtime]"
      }
      "
    `);
  });
});

describe("exportFiles", () => {
  it("lists the module diagram and one file per flow, the same on every run", () => {
    const files = exportFiles(graph, "mermaid");

    expect(files.map((file) => file.path)).toEqual(["modules.mmd", "flows/playerAction.mmd"]);
    expect(
      exportFiles(graphOf(pokerSpec, factsOf([...pokerEdges, violationEdge])), "mermaid"),
    ).toEqual(files);
    expect(exportFiles(graph, "d2").map((file) => file.path)).toEqual([
      "modules.d2",
      "flows/playerAction.d2",
    ]);
  });

  it("makes ids and file names safe for odd names", () => {
    const odd = graphOf(
      specOf({
        layers: { order: ["core-x"] },
        modules: {
          "web-app": { layer: "core-x", path: "src/a", deps: ["api"] },
          api: { layer: "core-x", path: "src/b" },
        },
        flows: { "sign-in": ['user → web-app: "go"; now'] },
      }),
      factsOf([edge("src/a/x.ts", "src/b/x.ts")], ["src/a/x.ts", "src/b/x.ts"]),
    );

    expect(safeId("9lives")).toBe("_9lives");
    expect(exportFiles(odd, "mermaid").map((file) => file.path)).toEqual([
      "modules.mmd",
      "flows/sign-in.mmd",
    ]);
    expect(moduleMermaid(odd)).toContain('m_web_app["web-app"]');
    expect(flowMermaid(odd, "sign-in")).toContain(
      '  actor user as user\n  participant web_app as web-app\n  user->>web_app: "go"  now [⚙ runtime]',
    );
    expect(flowMermaid(odd, "nope")).toBe("sequenceDiagram\n");
    expect(moduleD2(odd)).toContain("core_x.web_app -> core_x.api");
  });
});
