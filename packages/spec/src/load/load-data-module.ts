import { execFile } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import type { SpecIssue } from "../spec-result.ts";
import { LOADER_SOURCE, REPLY_MARKER } from "./loader-source.ts";

export const DEFAULT_LOAD_TIMEOUT_MS = 5000;
const MAX_REPLY_BYTES = 8 * 1024 * 1024;
const MAX_STDERR_CHARS = 400;
const UNSAFE_PERMISSION_PATH = /[,*]/;

const LoaderReply = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), value: z.unknown() }),
  z.object({
    ok: z.literal(false),
    issues: z.array(z.object({ path: z.string(), message: z.string() })),
  }),
]);

export type LoadSpecOptions = { timeoutMs?: number };

export type DataModuleResult = { ok: true; value: unknown } | { ok: false; issues: SpecIssue[] };

export type DataModuleRequest = {
  path: string;
  label: string;
  missingMessage: string;
  timeoutMs?: number;
};

type LoaderRun = { stdout: string; stderr: string; isTimeout: boolean; isOverflow: boolean };

const failure = (message: string): DataModuleResult => ({
  ok: false,
  issues: [{ path: "", message }],
});

const loaderEnv = (): NodeJS.ProcessEnv =>
  process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};

const resolveFile = (
  request: DataModuleRequest,
): { path: string } | { failure: DataModuleResult } => {
  try {
    const path = realpathSync.native(request.path);
    if (!statSync(path).isFile()) return { failure: failure(`${request.path} is not a file`) };
    return { path };
  } catch {
    return { failure: failure(request.missingMessage) };
  }
};

const runLoader = (path: string, label: string, timeoutMs: number): Promise<LoaderRun> =>
  new Promise((resolve) => {
    const args = [
      "--permission",
      `--allow-fs-read=${dirname(path)}`,
      "--no-warnings",
      "--input-type=module",
      "--eval",
      LOADER_SOURCE,
      "--",
      path,
      label,
    ];
    const options = {
      env: loaderEnv(),
      timeout: timeoutMs,
      killSignal: "SIGKILL",
      maxBuffer: MAX_REPLY_BYTES,
      windowsHide: true,
      encoding: "utf8",
    } as const;
    execFile(process.execPath, args, options, (error, stdout, stderr) => {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      resolve({
        stdout,
        stderr,
        isTimeout: error?.killed === true && code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
        isOverflow: code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
      });
    });
  });

const readReply = (stdout: string): z.infer<typeof LoaderReply> | undefined => {
  const line = stdout
    .split("\n")
    .reverse()
    .find((candidate) => candidate.startsWith(REPLY_MARKER));
  if (line === undefined) return undefined;
  try {
    const parsed = LoaderReply.safeParse(JSON.parse(line.slice(REPLY_MARKER.length)));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const describeCrash = (run: LoaderRun, label: string): string => {
  const detail = run.stderr.trim().slice(0, MAX_STDERR_CHARS);
  return detail === ""
    ? `the ${label} loader stopped without an answer`
    : `the ${label} loader crashed: ${detail}`;
};

export const loadDataModule = async (request: DataModuleRequest): Promise<DataModuleResult> => {
  const timeoutMs = request.timeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS;
  const { label } = request;
  const resolved = resolveFile(request);
  if ("failure" in resolved) return resolved.failure;
  if (UNSAFE_PERMISSION_PATH.test(dirname(resolved.path))) {
    return failure(
      `the ${label} folder path contains ',' or '*'; move the project to another path`,
    );
  }
  const run = await runLoader(resolved.path, label, timeoutMs);
  if (run.isTimeout) {
    return failure(
      `the ${label} did not finish in ${timeoutMs / 1000} s; check for an endless loop or a promise that never settles`,
    );
  }
  if (run.isOverflow) return failure(`the ${label} produced too much data`);
  const reply = readReply(run.stdout);
  if (!reply) return failure(describeCrash(run, label));
  return reply.ok ? { ok: true, value: reply.value } : { ok: false, issues: reply.issues };
};
