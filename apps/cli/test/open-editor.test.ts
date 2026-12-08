import { describe, expect, it } from "vitest";
import { editorCommand, editorOf, openInEditor } from "@/shared/lib/open-editor.ts";

describe("editorCommand", () => {
  it("puts the line where each editor expects it", () => {
    expect(editorCommand("vim", "a.ts", 3)).toEqual({ command: "vim", args: ["+3", "a.ts"] });
    expect(editorCommand("/usr/local/bin/nvim", "a.ts", 3).args).toEqual(["+3", "a.ts"]);
    expect(editorCommand("code -w", "a.ts", 3)).toEqual({
      command: "code",
      args: ["-w", "-g", "a.ts:3"],
    });
    expect(editorCommand("Cursor.exe", "a.ts", 3).args).toEqual(["-g", "a.ts:3"]);
    expect(editorCommand("subl", "a.ts", 3).args).toEqual(["a.ts:3"]);
    expect(editorCommand("webstorm", "a.ts", 3).args).toEqual(["--line", "3", "a.ts"]);
    expect(editorCommand("", "a.ts", 0)).toEqual({ command: "vi", args: ["+1", "a.ts"] });
  });

  it("prefers VISUAL, then EDITOR, then vi", () => {
    expect(editorOf({ VISUAL: "code", EDITOR: "vim" })).toBe("code");
    expect(editorOf({ EDITOR: " nano " })).toBe("nano");
    expect(editorOf({})).toBe("vi");
  });

  it("runs the editor in the project with the file made absolute", () => {
    const status = openInEditor({ EDITOR: "true" }, process.cwd(), {
      file: "package.json",
      line: 2,
    });

    expect(status).toBe(0);
  });
});
