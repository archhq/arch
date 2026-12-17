import { z } from "zod";
import { FlowStep, SpecInfraNode, SpecRule, moduleShape } from "./spec.ts";
import { Identifier, Name, RepoPath } from "./names.ts";

export const MAX_PATCH_OPS = 200;

const hasAnyField = (keys: readonly string[]) => (op: Record<string, unknown>) =>
  keys.some((key) => op[key] !== undefined);

const AT_LEAST_ONE = "set at least one field to change";

const names = z.array(Name);
const identifiers = z.array(Identifier);

export const AddModuleOp = z.strictObject({
  op: z.literal("addModule"),
  name: Name,
  ...moduleShape,
});

export const RemoveModuleOp = z.strictObject({ op: z.literal("removeModule"), name: Name });

export const MoveModuleOp = z.strictObject({
  op: z.literal("moveModule"),
  name: Name,
  layer: Name,
});

export const RenameModuleOp = z.strictObject({
  op: z.literal("renameModule"),
  name: Name,
  newName: Name,
});

export const SetPathOp = z.strictObject({
  op: z.literal("setPath"),
  name: Name,
  path: RepoPath,
});

export const AddContractOp = z.strictObject({
  op: z.literal("addContract"),
  name: Name,
  owner: Name.optional(),
  methods: identifiers.default([]),
  events: identifiers.default([]),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export const UpdateContractOp = z
  .strictObject({
    op: z.literal("updateContract"),
    name: Name,
    owner: Name.nullable().optional(),
    methods: identifiers.optional(),
    events: identifiers.optional(),
    schema: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .refine(hasAnyField(["owner", "methods", "events", "schema"]), AT_LEAST_ONE);

export const RemoveContractOp = z.strictObject({ op: z.literal("removeContract"), name: Name });

export const SetDepsOp = z
  .strictObject({
    op: z.literal("setDeps"),
    module: Name,
    deps: names.optional(),
    provides: names.optional(),
    consumes: names.optional(),
  })
  .refine(hasAnyField(["deps", "provides", "consumes"]), AT_LEAST_ONE);

export const AddFlowOp = z.strictObject({
  op: z.literal("addFlow"),
  name: Name,
  steps: z.array(FlowStep).min(1),
});

export const UpdateFlowOp = z.strictObject({
  op: z.literal("updateFlow"),
  name: Name,
  steps: z.array(FlowStep).min(1),
});

export const RemoveFlowOp = z.strictObject({ op: z.literal("removeFlow"), name: Name });

export const AddRuleOp = z.strictObject({
  op: z.literal("addRule"),
  rule: SpecRule,
  at: z.number().int().min(0).optional(),
});

export const RemoveRuleOp = z.strictObject({ op: z.literal("removeRule"), id: Name });

export const SetInfraOp = z.strictObject({
  op: z.literal("setInfra"),
  name: Name,
  ...SpecInfraNode.shape,
});

export const RemoveInfraOp = z.strictObject({ op: z.literal("removeInfra"), name: Name });

export const PatchOp = z.discriminatedUnion("op", [
  AddModuleOp,
  RemoveModuleOp,
  MoveModuleOp,
  RenameModuleOp,
  SetPathOp,
  AddContractOp,
  UpdateContractOp,
  RemoveContractOp,
  SetDepsOp,
  AddFlowOp,
  UpdateFlowOp,
  RemoveFlowOp,
  AddRuleOp,
  RemoveRuleOp,
  SetInfraOp,
  RemoveInfraOp,
]);
export type PatchOp = z.infer<typeof PatchOp>;

/** No ops is a valid patch: the spec already says the right thing and the code has to change to match it. */
export const Patch = z.strictObject({
  rationale: z.string().min(1).max(1000),
  ops: z.array(PatchOp).max(MAX_PATCH_OPS),
});
export type Patch = z.infer<typeof Patch>;
export type PatchInput = z.input<typeof Patch>;
