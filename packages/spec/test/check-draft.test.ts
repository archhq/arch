import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { checkDraft } from "../src/index.ts";

const files = [
  "src/domain/poker/engine.ts",
  "src/app/lobby/lobby.ts",
  "src/app/session/session.ts",
  "src/transport/ws/server.ts",
  "src/transport/discord/activity.ts",
  "src/infra/storage/table-repo.ts",
  "src/main.ts",
];

describe("checkDraft", () => {
  it("accepts a draft whose modules all match files, and lists unmapped files", () => {
    const checked = checkDraft(discordPokerSpec, files);

    expect(checked.ok && checked.unmapped).toEqual(["src/main.ts"]);
  });

  it("rejects an invalid draft with paths", () => {
    expect(checkDraft({ name: "x" }, files)).toMatchObject({
      ok: false,
      issues: [expect.stringMatching(/^layers: /), expect.stringMatching(/^modules: /)],
    });
  });

  it("rejects modules that match nothing and paths that overlap", () => {
    const draft = {
      ...discordPokerSpec,
      modules: {
        ...discordPokerSpec.modules,
        ghost: { layer: "infra", path: "src/ghost" },
        app: { layer: "application", path: "src/app/lobby/**" },
      },
    };

    expect(checkDraft(draft, files)).toEqual({
      ok: false,
      issues: [
        'modules.ghost.path: "src/ghost" matches no scanned file',
        "src/app/lobby/lobby.ts matches the paths of lobby and app; make module paths disjoint",
      ],
    });
  });
});
