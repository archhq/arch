import { z } from "zod";
import { Identifier, Name, RepoPath } from "./names.ts";
import { addDuplicateIssues } from "./unique.ts";

export const FLOW_STEP_PATTERN =
  /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*(?:→|->)\s*([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(\S.*)$/u;

export const RULE_KINDS = ["forbid", "noCycles", "maxDeps", "onlyThroughContracts"] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export const SpecLayers = z
  .strictObject({
    order: z.array(Name).min(1),
    direction: z.literal("inward").default("inward"),
  })
  .superRefine((layers, ctx) => {
    addDuplicateIssues(ctx, layers.order, ["order"], "layer");
  });
export type SpecLayers = z.infer<typeof SpecLayers>;

export const SpecContract = z.strictObject({
  owner: Name.optional(),
  methods: z.array(Identifier).default([]),
  events: z.array(Identifier).default([]),
  schema: z.record(z.string(), z.unknown()).optional(),
});
export type SpecContract = z.infer<typeof SpecContract>;

export const moduleShape = {
  layer: Name,
  path: RepoPath,
  deps: z.array(Name).default([]),
  provides: z.array(Name).default([]),
  consumes: z.array(Name).default([]),
};

export const SpecModule = z.strictObject(moduleShape);
export type SpecModule = z.infer<typeof SpecModule>;

export const FlowStep = z.string().regex(FLOW_STEP_PATTERN, "use 'from → to: message'");
export type FlowStep = z.infer<typeof FlowStep>;

export const SpecFlow = z.array(FlowStep).min(1);
export type SpecFlow = z.infer<typeof SpecFlow>;

export const SpecInfraNode = z.strictObject({
  runtime: z.string().min(1).optional(),
  kind: z.string().min(1).optional(),
  hosts: z.array(Name).default([]),
  usedBy: z.array(Name).default([]),
});
export type SpecInfraNode = z.infer<typeof SpecInfraNode>;

export const ForbidClause = z.strictObject({
  from: Name,
  to: z.union([Name, z.array(Name).min(1)]),
});
export type ForbidClause = z.infer<typeof ForbidClause>;

export const MaxDepsClause = z.strictObject({
  max: z.number().int().min(0),
  of: Name.optional(),
});
export type MaxDepsClause = z.infer<typeof MaxDepsClause>;

export const SpecRule = z
  .strictObject({
    id: Name,
    why: z.string().min(1).max(500).optional(),
    forbid: ForbidClause.optional(),
    noCycles: z.literal(true).optional(),
    maxDeps: MaxDepsClause.optional(),
    onlyThroughContracts: z.literal(true).optional(),
  })
  .superRefine((rule, ctx) => {
    const kinds = RULE_KINDS.filter((kind) => rule[kind] !== undefined);
    if (kinds.length === 1) return;
    ctx.addIssue({
      code: "custom",
      message:
        kinds.length === 0
          ? `a rule needs one of ${RULE_KINDS.join(", ")}`
          : `a rule has exactly one kind, found ${kinds.join(", ")}`,
    });
  });
export type SpecRule = z.infer<typeof SpecRule>;

export const Spec = z
  .strictObject({
    name: Name,
    layers: SpecLayers,
    contracts: z.record(Name, SpecContract).default({}),
    modules: z.record(Name, SpecModule),
    flows: z.record(Name, SpecFlow).default({}),
    infra: z.record(Name, SpecInfraNode).default({}),
    rules: z.array(SpecRule).default([]),
  })
  .superRefine((spec, ctx) => {
    addDuplicateIssues(
      ctx,
      spec.rules.map((rule) => rule.id),
      ["rules"],
      "rule id",
      ["id"],
    );
  });
export type Spec = z.infer<typeof Spec>;
export type SpecInput = z.input<typeof Spec>;
