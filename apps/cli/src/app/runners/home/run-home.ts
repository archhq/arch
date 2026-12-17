import { findProjectRoot } from "@arch/spec";
import { HOME_COMMANDS } from "@/features/home/lib/home-commands.ts";
import { failureNotice } from "@/features/home/lib/command-notice.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { openBrowser } from "@/shared/lib/open-browser.ts";
import { openInEditor } from "@/shared/lib/open-editor.ts";
import { buildHtmlPage } from "@/app/runners/view/html-page.ts";
import { renderPage } from "@/features/html-view/lib/render-page.ts";
import { type HtmlServer, serveHtml } from "@/app/runners/view/serve-html.ts";
import { DEFAULT_DIFF_REF } from "@/app/runners/view/load-diff.ts";
import { type ViewData, loadView } from "@/app/runners/view/load-view.ts";
import type { ViewerState } from "@/views/viewer/viewer-view.tsx";
import { ensureProject } from "./ensure-project.ts";
import { ensureProviders } from "./ensure-providers.ts";
import { hasHomeCommand, runHomeCommand } from "./run-home-command.ts";

const TITLE = "arch";

const withNotice = (data: ViewData, notice: string): ViewData => {
  const { notice: _replaced, ...rest } = data;
  return notice === "" ? rest : { ...rest, notice };
};

const openWebView = async (
  ctx: CliContext,
  current: HtmlServer | undefined,
): Promise<{ server: HtmlServer; notice: string }> => {
  const server =
    current ??
    (await serveHtml(async (nonce) =>
      renderPage(await buildHtmlPage(ctx.cwd, DEFAULT_DIFF_REF), nonce),
    ));
  openBrowser(server.url);
  return { server, notice: `Opened ${server.url} (it stays up while arch runs)` };
};

export const runHome = async (ctx: CliContext): Promise<number> => {
  await ensureProviders(ctx);
  const ready = await ensureProject(ctx);
  if (!ready.isReady) return ready.exitCode;
  const { launchViewer } = await import("@/app/runners/view/launch-viewer.tsx");
  let state: ViewerState = { screen: "graph" };
  let notice = ready.notice;
  let web: HtmlServer | undefined;
  try {
    for (;;) {
      const data = await loadView(ctx.cwd).catch((error: unknown) => {
        throw new CliError(`arch: ${(error as Error).message}`, {
          hint: "Fix arch/spec.js, then run arch again.",
        });
      });
      const shown = [notice, data.notice].filter(Boolean).join(" · ");
      const exit = await launchViewer(
        withNotice(data, shown),
        state,
        (target) => openInEditor(ctx.env, findProjectRoot(ctx.cwd), target),
        { title: TITLE, list: HOME_COMMANDS },
      );
      if (!exit) return EXIT.ok;
      state = exit.state;
      const { key, text } = exit.call;
      if (key === "w") {
        const opened = await openWebView(ctx, web);
        web = opened.server;
        notice = opened.notice;
      } else if (hasHomeCommand(key)) notice = await runHomeCommand(ctx, key, text);
      else notice = failureNotice({ message: `no command on ${key}` });
    }
  } finally {
    await web?.close();
  }
};
