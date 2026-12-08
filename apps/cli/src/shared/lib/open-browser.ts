import { spawn } from "node:child_process";

type Opener = { command: string; args: (url: string) => string[] };

const OPENERS: Partial<Record<NodeJS.Platform, Opener>> = {
  darwin: { command: "open", args: (url) => [url] },
  win32: { command: "cmd", args: (url) => ["/c", "start", "", url] },
};
const DEFAULT_OPENER: Opener = { command: "xdg-open", args: (url) => [url] };

export const openBrowser = (url: string, platform: NodeJS.Platform = process.platform): void => {
  const opener = OPENERS[platform] ?? DEFAULT_OPENER;
  const child = spawn(opener.command, opener.args(url), { stdio: "ignore", detached: true });
  child.on("error", () => undefined);
  child.unref();
};
