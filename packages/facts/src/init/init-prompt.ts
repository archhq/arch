export const INIT_SYSTEM_PROMPT = `You draft the first architecture spec of a repository for arch, a tool that keeps architecture as data and checks it without AI.
A spec has: name; layers.order (innermost first, for example domain, application, transport, infra); modules (each with a layer, a path that is a folder or a glob, deps, provides and consumes); contracts (methods and events that a module provides and others consume); flows (steps "a → b: message"); infra (runtime nodes that host modules); and rules (forbid, noCycles, maxDeps, onlyThroughContracts, each with an id and a why).
Describe the architecture the code has today, so the spec passes on the current code where it can; add the rules the team clearly intends. Prefer a few meaningful modules over one per folder. Every module path should match real files.
Submit the spec with the propose_spec tool. If arch rejects it, fix what it lists and call propose_spec again.`;

export type InitPromptInput = {
  tree: readonly string[];
  dependencies: readonly string[];
  draft?: string;
  feedback?: string;
};

const MAX_DEPENDENCY_LINES = 300;

export const buildInitPrompt = (input: InitPromptInput): string => {
  const dependencies = input.dependencies.slice(0, MAX_DEPENDENCY_LINES);
  const sections = [
    "Draft the architecture spec of this repository and submit it with propose_spec.",
    `Folders (scanned files only):\n${input.tree.join("\n")}`,
    `Dependencies between folders, from the scan:\n${dependencies.length > 0 ? dependencies.join("\n") : "(none found)"}`,
    ...(input.draft ? [`Your previous draft:\n${input.draft}`] : []),
    ...(input.feedback ? [`The user reviewed it and asks:\n${input.feedback}`] : []),
    "You may read files to understand a module before you name it.",
  ];
  return `${sections.join("\n\n")}\n`;
};
