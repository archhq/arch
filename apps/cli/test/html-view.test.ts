import { request } from "node:http";
import { type FixtureRepo, discordPokerRepo, withDeliberateViolation } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { buildHtmlPage } from "@/app/runners/view/html-page.ts";
import { type HtmlServer, serveHtml } from "@/app/runners/view/serve-html.ts";
import { specAtRef } from "@/app/runners/view/spec-at-ref.ts";
import { renderPage } from "@/features/html-view/lib/render-page.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let repo: FixtureRepo | undefined;
let server: HtmlServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
  repo?.cleanup();
  repo = undefined;
});

type Response = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
};

const get = (
  port: number,
  path: string,
  host = `127.0.0.1:${port}`,
  method = "GET",
): Promise<Response> =>
  new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers: { host } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        body += chunk;
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });

const RESOURCE_URL =
  /(?:src|href)\s*=\s*["']?(?:https?:)?\/\/|url\(\s*["']?(?:https?:)?\/\/|@import/i;

describe("serveHtml", () => {
  it("serves the page only to requests with the token and a local Host", async () => {
    server = await serveHtml(async (nonce) => `<p>${nonce}</p>`);
    const { port, token } = server;

    expect(server.url).toBe(`http://127.0.0.1:${port}/?token=${token}`);
    expect(port).toBeGreaterThan(0);
    expect((await get(port, "/")).status).toBe(403);
    expect((await get(port, "/?token=wrong")).status).toBe(403);
    expect((await get(port, `/?token=${token}`, "evil.example:80")).status).toBe(403);
    expect((await get(port, `/?token=${token}`, `127.0.0.1:${port}`, "POST")).status).toBe(405);
    expect((await get(port, `/other?token=${token}`)).status).toBe(404);
    const page = await get(port, `/?token=${token}`, `localhost:${port}`);
    expect(page.status).toBe(200);
    const nonce = /<p>(.+)<\/p>/.exec(page.body)![1]!;
    expect(page.headers["content-security-policy"]).toContain(`script-src 'nonce-${nonce}'`);
    expect(page.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(page.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("answers 500 when the page cannot be built", async () => {
    server = await serveHtml(async () => {
      throw new Error("spec broke");
    });

    const page = await get(server.port, `/?token=${server.token}`);
    expect(page).toMatchObject({
      status: 500,
      body: "arch could not build the page: spec broke\n",
    });
  });
});

describe("buildHtmlPage", () => {
  it("builds one offline page with the graph, the flows, the violations and the diff against HEAD", async () => {
    repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    writeTruthfulFacts(repo);
    const spec = await import("@arch/testkit").then((testkit) => testkit.discordPokerSpec);
    repo.write({
      "arch/spec.js": `export default ${JSON.stringify({ ...spec, modules: { ...spec.modules, bots: { layer: "application", path: "src/app/bots", consumes: ["GameEngine"] } } })};\n`,
    });

    const model = await buildHtmlPage(repo.root, "HEAD");
    const html = renderPage(model, "n0nce");

    expect(model.diff).toMatchObject({ kind: "ready", ref: "HEAD", isEmpty: false });
    expect(model.diff.kind === "ready" && model.diff.summary).toEqual([
      "module bots added",
      "dependency bots → poker added",
    ]);
    expect(model.flows).toMatchObject([{ name: "playerAction", total: 5 }]);
    expect(model.violations.map((violation) => violation.rule)).toContain("domain-pure");
    expect(html).toContain('<script nonce="n0nce">');
    expect(html).toContain('<g class="module box-added" data-module="bots">');
    expect(html).toContain("src/domain/poker/engine.ts:3");
    expect(html).not.toMatch(RESOURCE_URL);
    const markerIds = [...html.matchAll(/<marker id="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(markerIds).size).toBe(markerIds.length);
  });

  it("explains when the spec cannot be read at the ref, and when nothing changed", async () => {
    repo = createPokerProject();

    const missing = await buildHtmlPage(repo.root, "no-such-ref");
    const same = await buildHtmlPage(repo.root, "HEAD");

    expect(missing.diff).toMatchObject({ kind: "unavailable", ref: "no-such-ref" });
    expect(renderPage(missing, "n")).toContain("Cannot compare with no-such-ref:");
    expect(same.diff).toMatchObject({ kind: "ready", isEmpty: true });
    expect(renderPage(same, "n")).toContain("arch/spec.js is the same as at HEAD.");
    expect(renderPage({ ...same, flows: [], violations: [], notice: "stale" }, "n")).toContain(
      "arch/spec.js declares no flows.",
    );
  });
});

describe("specAtRef", () => {
  it("refuses option-like refs and reports an invalid spec at the ref", async () => {
    repo = createPokerProject();
    repo.commit("break spec", { "arch/spec.js": "export default { name: 1 };\n" });

    expect(await specAtRef(repo.root, "--output=/tmp/x")).toEqual({
      ok: false,
      reason: '"--output=/tmp/x" is not a git revision',
    });
    const broken = await specAtRef(repo.root, "HEAD");
    expect(broken.ok).toBe(false);
    expect(!broken.ok && broken.reason).toMatch(/^arch\/spec.js at HEAD is invalid: /);
    expect((await specAtRef(repo.root, "HEAD~1")).ok).toBe(true);
  });
});
