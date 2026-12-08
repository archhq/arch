import { afterEach, describe, expect, it } from "vitest";
import { ruleRows } from "@/features/rules/lib/rule-rows.ts";
import { rulesAction, rulesFooter } from "@/features/rules/lib/rules-keymap.ts";
import { parseSpecPath, specLine } from "@/features/rules/lib/spec-line.ts";
import { reduceRules } from "@/features/rules/model/rules-state.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { RulesView } from "@/views/rules/rules-view.tsx";
import { ViewerView } from "@/views/viewer/viewer-view.tsx";
import { renderAt, trimFrame } from "./render-at.tsx";
import { until } from "./until.ts";
import { pokerView, pokerViewSpec } from "./view-fixture.ts";

const SPEC_SOURCE = `export default ${JSON.stringify(pokerViewSpec, null, 2)};\n`;

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

describe("RulesView", () => {
  it("groups violations by rule with their evidence", async () => {
    const view = renderAt(
      <RulesView
        graph={pokerView().graph}
        specSource={SPEC_SOURCE}
        onOpen={() => {}}
        onGraph={() => {}}
        onQuit={() => {}}
      />,
      100,
      24,
    );
    mounted.push(view.unmount);
    const frame = await until(view.lastFrame, "q quit");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · rules · 3 errors · 1 warning
      domain-pure (1 violation)
        ✗ poker depends on storage, which domain-pure forbids
          why: domain must not depend on transport, infra
      ›   src/domain/poker/engine.ts:3  import x from "../src/infra/storage/table-repo.ts";
      layers (1 violation)
        ✗ poker (domain) depends on storage (infra), an outer layer
          why: dependencies point inward: a module may use modules of its own layer or of an inner one (l…
          src/domain/poker/engine.ts:3  import x from "../src/infra/storage/table-repo.ts";
      via-contracts (1 violation)
        ✗ poker uses storage without a contract between them or a declared dependency
          why: a module may use another only through a contract it consumes and the other provides, or a …
          src/domain/poker/engine.ts:3  import x from "../src/infra/storage/table-repo.ts";
      flows (1 violation)
        ! step "ws → session: act" of flow playerAction has no edge in the code and no contract that name…
          why: every step of a flow should be backed by a dependency in the code or a contract method or …
          arch/spec.js flows.playerAction[1]






      ↑↓/jk choose · space page · enter open in $EDITOR · g graph · q quit"
    `);
  });

  it("opens $EDITOR at the evidence line on enter, spec lines included", async () => {
    const opened: EditorTarget[] = [];
    const view = renderAt(
      <RulesView
        graph={pokerView().graph}
        specSource={SPEC_SOURCE}
        onOpen={(target) => opened.push(target)}
        onGraph={() => {}}
        onQuit={() => {}}
      />,
      100,
      24,
    );
    mounted.push(view.unmount);
    await until(view.lastFrame, "q quit");

    view.stdin.write("\r");
    await until(() => String(opened.length), "1");
    view.stdin.write(" ");
    await until(view.lastFrame, "›   arch/spec.js flows.playerAction[1]");
    view.stdin.write("\r");
    await until(() => String(opened.length), "2");

    expect(opened[0]).toEqual({ file: "src/domain/poker/engine.ts", line: 3 });
    expect(opened[1]?.file).toBe("arch/spec.js");
    expect(SPEC_SOURCE.split("\n")[opened[1]!.line - 1]).toContain('"ws → session: act"');
  });

  it("explains an empty list with or without facts", async () => {
    const clean = renderAt(
      <RulesView
        graph={{ ...pokerView().graph, violations: [] }}
        specSource=""
        onOpen={() => {}}
        onGraph={() => {}}
        onQuit={() => {}}
      />,
      100,
      10,
    );
    const unscanned = renderAt(
      <RulesView
        graph={pokerView(null).graph}
        specSource=""
        onOpen={() => {}}
        onGraph={() => {}}
        onQuit={() => {}}
      />,
      100,
      10,
    );
    mounted.push(clean.unmount, unscanned.unmount);

    expect(await until(clean.lastFrame, "No violations")).toContain("0 errors");
    expect(await until(unscanned.lastFrame, "run arch scan")).toContain("No arch/facts.json yet");
  });
});

describe("ViewerView rules screen", () => {
  it("opens from the graph with r and from the flows with r, and goes back with g", async () => {
    const { graph, layout, cells } = pokerView();
    const view = renderAt(
      <ViewerView
        graph={graph}
        layout={layout}
        cells={cells}
        specSource={SPEC_SOURCE}
        initial={{ screen: "graph" }}
        onOpen={() => {}}
        onQuit={() => {}}
      />,
      120,
      30,
    );
    mounted.push(view.unmount);
    await until(view.lastFrame, "r rules");

    view.stdin.write("r");
    await until(view.lastFrame, "arch view · rules");
    view.stdin.write("f");
    await until(view.lastFrame, "playerAction (1/1)");
    view.stdin.write("r");
    await until(view.lastFrame, "arch view · rules");
    view.stdin.write("g");
    const frame = await until(view.lastFrame, "r rules");

    expect(frame).toContain("poker · domain");
  });
});

describe("specLine", () => {
  it("finds the line of a key, an array element and a quoted key", () => {
    const source = [
      "export default {",
      "  modules: {",
      "    lobby: {",
      '      consumes: ["GameEngine", "TableRepo"],',
      "    },",
      '    "web-app": { layer: "ui" },',
      "  },",
      "  flows: {",
      "    join: [",
      '      "a → b: x",',
      "      // a comment",
      '      "b → c: y",',
      "    ],",
      "  },",
      "};",
    ].join("\n");

    expect(parseSpecPath("flows.join[1]")).toEqual([
      { key: "flows" },
      { key: "join" },
      { index: 1 },
    ]);
    expect(specLine(source, "flows.join[1]")).toBe(12);
    expect(specLine(source, "modules.lobby.consumes[1]")).toBe(4);
    expect(specLine(source, "modules.web-app.path")).toBe(6);
    expect(specLine(source, "flows.join[7]")).toBe(9);
    expect(specLine(source, "ghost")).toBe(1);
  });
});

describe("rules rows and keys", () => {
  it("points file evidence at line 1 and keeps the cursor in range", () => {
    const rows = ruleRows(
      [
        {
          id: "mapping:unmapped",
          rule: "mapping",
          kind: "mapping",
          severity: "warning",
          message: "1 file(s) belong to no module",
          why: "w",
          evidence: [{ kind: "file", file: "src/main.ts" }],
        },
      ],
      "",
    );

    expect(rows.map((row) => row.text)).toEqual([
      "mapping (1 violation)",
      "  ! 1 file(s) belong to no module",
      "    why: w",
      "    src/main.ts",
    ]);
    expect(rows.at(-1)?.target).toEqual({ file: "src/main.ts", line: 1 });
    expect(reduceRules({ cursor: 0 }, { type: "cursor", by: 40 }, 3)).toEqual({ cursor: 2 });
    expect(reduceRules({ cursor: 2 }, { type: "graph" }, 3)).toEqual({ cursor: 2 });
    expect(rulesAction("K", {}, { hasFlows: true })).toEqual({ type: "cursor", by: -1 });
    expect(rulesAction("", { downArrow: true }, { hasFlows: true })).toEqual({
      type: "cursor",
      by: 1,
    });
    expect(rulesAction("", { escape: true }, { hasFlows: true })).toEqual({ type: "quit" });
    expect(rulesAction("f", {}, { hasFlows: false })).toEqual({ type: "none" });
    expect(rulesFooter({ hasFlows: true })).toContain("f flows");
  });
});
