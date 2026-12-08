import { escapeXml as escape } from "@arch/graph";
import type { PageDiff, PageFlow, PageModel, PageViolation } from "./page-model.ts";

const STYLE = `
:root { color-scheme: light dark; --fg: #1d1d1f; --muted: #6e6e73; --bg: #ffffff; --panel: #f5f5f7; --line: #3a3a3c;
  --contract: #2f6fdb; --violation: #d0312d; --warning: #b26a00; --ok: #1f8a3b; --undeclared: #b03ab0; --unbacked: #9a9a9e; }
@media (prefers-color-scheme: dark) { :root { --fg: #f5f5f7; --muted: #a1a1a6; --bg: #1c1c1e; --panel: #2c2c2e; --line: #d1d1d6; } }
* { box-sizing: border-box; }
body { margin: 0; font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--fg); background: var(--bg); }
header { padding: 12px 20px; border-bottom: 1px solid var(--panel); display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
h1 { font-size: 16px; margin: 0; }
nav button, .modes button { font: inherit; padding: 4px 12px; border-radius: 6px; border: 1px solid var(--panel); background: transparent; color: var(--fg); cursor: pointer; }
nav button[aria-selected="true"], .modes button[aria-pressed="true"] { background: var(--panel); font-weight: 600; }
main { padding: 16px 20px; }
section[hidden] { display: none; }
.notice { color: var(--warning); }
.scroll { overflow: auto; border: 1px solid var(--panel); border-radius: 8px; padding: 8px; }
.arch-svg { font: 14px ui-monospace, SFMono-Regular, Menlo, monospace; }
.layer { fill: var(--muted); }
.module rect { fill: var(--bg); stroke: var(--line); stroke-width: 1.5; }
.module text { fill: var(--fg); }
.box-added rect { stroke: var(--ok); stroke-width: 2.5; } .box-removed rect { stroke: var(--violation); stroke-dasharray: 5 4; }
.box-moved rect { stroke: var(--warning); stroke-width: 2.5; } .box-changed rect { stroke: var(--contract); stroke-width: 2.5; }
.box-kept rect { stroke: var(--unbacked); } .box-removed text, .box-kept text { fill: var(--muted); }
.edge { stroke-width: 1.5; }
.line-ok { stroke: var(--line); fill: var(--line); } .line-contract { stroke: var(--contract); fill: var(--contract); }
.line-undeclared { stroke: var(--undeclared); fill: var(--undeclared); } .line-unbacked { stroke: var(--unbacked); fill: var(--unbacked); }
.line-violation { stroke: var(--violation); fill: var(--violation); stroke-width: 2; }
.line-added { stroke: var(--ok); fill: var(--ok); stroke-width: 2; } .line-removed { stroke: var(--violation); fill: var(--violation); }
.line-kept { stroke: var(--unbacked); fill: var(--unbacked); }
.line-changed { stroke: var(--contract); fill: var(--contract); stroke-width: 2; }
polyline.edge { fill: none; }
.sequence text { fill: var(--fg); white-space: pre; }
.seq-lifeline, .seq-runtime { fill: var(--muted); } .seq-participant { font-weight: 600; }
.seq-edge { fill: var(--ok); } .seq-contract, .seq-event { fill: var(--contract); } .seq-missing { fill: var(--warning); }
.legend { color: var(--muted); margin: 8px 0 16px; }
.legend span { margin-right: 14px; } .swatch { display: inline-block; width: 18px; height: 0; border-top: 2px solid; vertical-align: middle; margin-right: 4px; }
.violations li { margin-bottom: 6px; } .error { color: var(--violation); } .warning { color: var(--warning); }
code { font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; }
.flow { margin-bottom: 24px; } .flow h3 { margin: 0 0 6px; font-size: 15px; }
`;

const SCRIPT = `
const show = (tab) => {
  for (const button of document.querySelectorAll("nav button")) button.setAttribute("aria-selected", String(button.dataset.tab === tab));
  for (const section of document.querySelectorAll("main > section")) section.hidden = section.dataset.tab !== tab;
  history.replaceState(null, "", location.search + "#" + tab);
};
for (const button of document.querySelectorAll("nav button")) button.addEventListener("click", () => show(button.dataset.tab));
for (const button of document.querySelectorAll(".modes button")) {
  button.addEventListener("click", () => {
    for (const other of document.querySelectorAll(".modes button")) other.setAttribute("aria-pressed", String(other === button));
    for (const view of document.querySelectorAll("[data-mode]")) view.hidden = view.dataset.mode !== button.dataset.show;
  });
}
show(["graph", "flows", "diff"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "graph");
`;

const LEGEND = [
  ["var(--line)", "solid", "declared"],
  ["var(--contract)", "solid", "via a contract"],
  ["var(--undeclared)", "solid", "not declared"],
  ["var(--unbacked)", "dashed", "no edge in the code yet"],
  ["var(--violation)", "dashed", "violation"],
] as const;

const legend = (): string =>
  `<p class="legend">${LEGEND.map(([color, line, text]) => `<span><i class="swatch" style="border-top: 2px ${line} ${color}"></i>${text}</span>`).join("")}</p>`;

const violationList = (violations: readonly PageViolation[]): string =>
  violations.length === 0
    ? "<p>No violations.</p>"
    : `<ul class="violations">${violations
        .map(
          (violation) =>
            `<li><strong class="${violation.severity}">${escape(violation.rule)}</strong> ${escape(violation.message)}${violation.evidence
              .map((line) => `<br><code>${escape(line)}</code>`)
              .join("")}</li>`,
        )
        .join("")}</ul>`;

const flowSection = (flows: readonly PageFlow[]): string =>
  flows.length === 0
    ? "<p>arch/spec.js declares no flows.</p>"
    : flows
        .map(
          (flow) =>
            `<div class="flow"><h3>${escape(flow.name)} <small>${flow.backed}/${flow.total} steps backed</small></h3>${flow.missing
              .map((step) => `<p class="warning">! no edge or event: ${escape(step)}</p>`)
              .join("")}<div class="scroll">${flow.svg}</div></div>`,
        )
        .join("");

const diffSection = (diff: PageDiff): string => {
  if (diff.kind === "unavailable")
    return `<p>Cannot compare with ${escape(diff.ref)}: ${escape(diff.reason)}</p>`;
  if (diff.isEmpty) return `<p>arch/spec.js is the same as at ${escape(diff.ref)}.</p>`;
  const modes = [
    ["together", "together"],
    ["before", `before (${diff.ref})`],
    ["after", "after (working copy)"],
  ] as const;
  return [
    `<p>Changes in arch/spec.js since <code>${escape(diff.ref)}</code>:</p>`,
    `<ul>${diff.summary.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>`,
    `<div class="modes">${modes
      .map(
        ([mode, label], index) =>
          `<button data-show="${mode}" aria-pressed="${index === 0}">${escape(label)}</button>`,
      )
      .join(" ")}</div>`,
    `<div class="scroll" data-mode="together">${diff.together}</div>`,
    `<div class="scroll" data-mode="before" hidden>${diff.before}</div>`,
    `<div class="scroll" data-mode="after" hidden>${diff.after}</div>`,
  ].join("");
};

export const renderPage = (model: PageModel, nonce: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escape(model.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<header>
<h1>${escape(model.title)}</h1>
<nav><button data-tab="graph">Graph</button> <button data-tab="flows">Flows</button> <button data-tab="diff">Diff</button></nav>
${model.notice ? `<span class="notice">${escape(model.notice)}</span>` : ""}
</header>
<main>
<section data-tab="graph">${legend()}<div class="scroll">${model.graphSvg}</div><h2>Violations</h2>${violationList(model.violations)}</section>
<section data-tab="flows" hidden>${flowSection(model.flows)}</section>
<section data-tab="diff" hidden>${diffSection(model.diff)}</section>
</main>
<script nonce="${escape(nonce)}">${SCRIPT}</script>
</body>
</html>
`;
