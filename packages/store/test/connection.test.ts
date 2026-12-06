import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate, openDatabase, openStore } from "../src/index.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "arch-store-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const tableNames = (raw: DatabaseSync): string[] =>
  (
    raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
      name: string;
    }[]
  ).map((row) => row.name);

describe("openDatabase", () => {
  it("applies the migrations and creates every table", () => {
    const connection = openDatabase();

    expect(tableNames(connection.raw)).toEqual(
      expect.arrayContaining([
        "attempts",
        "events",
        "kv",
        "migrations",
        "proposals",
        "runs",
        "tasks",
      ]),
    );
    connection.close();
  });

  it("creates the folder of a file database and keeps data between opens", async () => {
    const file = join(dir, ".arch", "state.db");

    const first = openStore(file);
    await first.kv.set("answer", "42");
    first.close();
    const second = openStore(file);

    expect(existsSync(file)).toBe(true);
    expect(await second.kv.get("answer")).toBe("42");
    second.close();
  });

  it("does not apply a migration twice", () => {
    const file = join(dir, "state.db");
    openDatabase(file).close();
    const connection = openDatabase(file);

    expect(migrate(connection.raw)).toEqual([]);
    connection.close();
  });

  it("enforces foreign keys", () => {
    const connection = openDatabase();

    expect(() =>
      connection.raw
        .prepare(
          "INSERT INTO tasks (id, migration_id, key, position, title, goal, rule_ids, files, depends_on, resolves, status) VALUES ('t', 'missing', 'T1', 0, 'a', 'b', '[]', '[]', '[]', '[]', 'pending')",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
    connection.close();
  });
});

describe("migrate", () => {
  it("runs each statement of a new migration and records it", () => {
    const raw = new DatabaseSync(":memory:");

    const applied = migrate(raw, [
      { tag: "0000_a", statements: ["CREATE TABLE a (x integer)", "CREATE TABLE b (y integer)"] },
    ]);

    expect(applied).toEqual(["0000_a"]);
    expect(tableNames(raw)).toEqual(expect.arrayContaining(["a", "b", "arch_migrations"]));
  });

  it("rolls a failing migration back and names it", () => {
    const raw = new DatabaseSync(":memory:");
    const broken = {
      tag: "0001_broken",
      statements: ["CREATE TABLE ok (x integer)", "CREATE TABLE ok (x integer)"],
    };

    expect(() => migrate(raw, [broken])).toThrow(/arch: database migration 0001_broken failed/);
    expect(tableNames(raw)).not.toContain("ok");
  });
});
