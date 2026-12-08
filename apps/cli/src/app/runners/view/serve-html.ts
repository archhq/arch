import { randomBytes, timingSafeEqual } from "node:crypto";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import type { AddressInfo } from "node:net";

export const LOCAL_HOST = "127.0.0.1";
const TOKEN_BYTES = 24;
const NONCE_BYTES = 16;

export type HtmlServer = { url: string; port: number; token: string; close(): Promise<void> };
export type RenderHtml = (nonce: string) => Promise<string>;

const sameToken = (expected: string, given: string | null): boolean => {
  if (given === null) return false;
  const [a, b] = [Buffer.from(expected), Buffer.from(given)];
  return a.length === b.length && timingSafeEqual(a, b);
};

const reply = (response: ServerResponse, status: number, text: string) => {
  response.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(`${text}\n`);
};

const securityHeaders = (nonce: string) => ({
  "content-type": "text/html; charset=utf-8",
  "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
});

export const serveHtml = async (render: RenderHtml): Promise<HtmlServer> => {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  let port = 0;
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const allowedHosts = [`${LOCAL_HOST}:${port}`, `localhost:${port}`];
    if (!allowedHosts.includes(request.headers.host ?? ""))
      return reply(response, 403, "forbidden host");
    const url = new URL(request.url ?? "/", `http://${LOCAL_HOST}:${port}`);
    if (!sameToken(token, url.searchParams.get("token")))
      return reply(response, 403, "missing or wrong token");
    if (request.method !== "GET") return reply(response, 405, "method not allowed");
    if (url.pathname !== "/") return reply(response, 404, "not found");
    const nonce = randomBytes(NONCE_BYTES).toString("base64");
    try {
      const html = await render(nonce);
      response.writeHead(200, securityHeaders(nonce));
      response.end(html);
    } catch (error) {
      reply(response, 500, `arch could not build the page: ${(error as Error).message}`);
    }
  };
  const server = createServer((request, response) => void handle(request, response));
  await new Promise<void>((resolve) => server.listen(0, LOCAL_HOST, resolve));
  port = (server.address() as AddressInfo).port;
  return {
    url: `http://${LOCAL_HOST}:${port}/?token=${token}`,
    port,
    token,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};
