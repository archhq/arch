import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { jsonSchemas, stringifySchema } from "../src/index.ts";

const jsonDir = join(import.meta.dirname, "..", "json");

describe("generated JSON Schemas", () => {
  it("are up to date (run `pnpm --filter @arch/schema generate`)", () => {
    for (const [name, schema] of Object.entries(jsonSchemas())) {
      const onDisk = readFileSync(join(jsonDir, name), "utf8");
      expect({ name, json: onDisk }).toEqual({ name, json: stringifySchema(schema) });
    }
  });

  it("have no stale files on disk", () => {
    expect(readdirSync(jsonDir).sort()).toEqual(Object.keys(jsonSchemas()).sort());
  });

  it("require the core fields of a spec", () => {
    const spec = jsonSchemas()["spec.json"] as { required: string[] };

    expect(spec.required).toEqual(expect.arrayContaining(["name", "layers", "modules"]));
  });

  it("forbid unknown keys in a spec module", () => {
    const spec = jsonSchemas()["spec.json"] as {
      properties: { modules: { additionalProperties: { additionalProperties: boolean } } };
    };

    expect(spec.properties.modules.additionalProperties.additionalProperties).toBe(false);
  });

  it("ends every file with a newline", () => {
    expect(stringifySchema({ a: 1 })).toBe('{\n  "a": 1\n}\n');
  });
});
