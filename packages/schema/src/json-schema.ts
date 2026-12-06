import { z } from "zod";
import { ArchConfig } from "./config.ts";
import { Facts } from "./facts.ts";
import { Patch } from "./patch.ts";
import { Plan } from "./plan.ts";
import { ProvidersFile } from "./provider.ts";
import { Spec } from "./spec.ts";

export function jsonSchemas(): Record<string, Record<string, unknown>> {
  const gen = (schema: z.ZodType, title: string) => ({
    title,
    ...z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }),
  });
  return {
    "spec.json": gen(Spec, "arch spec (arch/spec.js)"),
    "facts.json": gen(Facts, "arch facts (arch/facts.json)"),
    "config.json": gen(ArchConfig, "arch config (arch/arch.config.js)"),
    "patch.json": gen(Patch, "arch spec patch (propose_spec_patch input)"),
    "plan.json": gen(Plan, "arch migration plan (submit_plan input)"),
    "providers.json": gen(ProvidersFile, "arch provider profiles (providers.json)"),
  };
}

export function stringifySchema(schema: unknown): string {
  return `${JSON.stringify(schema, null, 2)}\n`;
}
