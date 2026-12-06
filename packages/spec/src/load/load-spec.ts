import { execFile } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import { parseSpec } from "../check/parse-spec.ts";
import { type SpecResult, specFailure } from "../spec-result.ts";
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

type LoaderRun = { stdout: string; stderr: string; isTimeout: boolean; isOverflow: boolean };

const loaderEnv = (): NodeJS.ProcessEnv =>
  process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};

const resolveSpecFile = (specPath: string): { path: string } | { failure: SpecResult } => {
  try {
    const path = realpathSync.native(specPath);
    if (!statSync(path).isFile()) {
      return { failure: specFailure(`${specPath} is not a file`) };
    }
    return { path };
  } catch {
    return {
      failure: specFailure(`no spec at ${specPath}; create arch/spec.js or run \`arch init\``),
    };
  }
};

const runLoader = (specPath: string, timeoutMs: number): Promise<LoaderRun> =>
  new Promise((resolve) => {
    const args = [
      "--permission",
      `--allow-fs-read=${dirname(specPath)}`,
      "--no-warnings",
      "--input-type=module",
      "--eval",
      LOADER_SOURCE,
      "--",
      specPath,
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

const describeCrash = (run: LoaderRun): string => {
  const detail = run.stderr.trim().slice(0, MAX_STDERR_CHARS);
  return detail === ""
    ? "the spec loader stopped without an answer"
    : `the spec loader crashed: ${detail}`;
};

export const loadSpec = async (
  specPath: string,
  options: LoadSpecOptions = {},
): Promise<SpecResult> => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS;
  const resolved = resolveSpecFile(specPath);
  if ("failure" in resolved) return resolved.failure;
  if (UNSAFE_PERMISSION_PATH.test(dirname(resolved.path))) {
    return specFailure(
      "the spec folder path contains ',' or '*'; move the project to another path",
    );
  }
  const run = await runLoader(resolved.path, timeoutMs);
  if (run.isTimeout) {
    return specFailure(
      `the spec did not finish in ${timeoutMs / 1000} s; check for an endless loop or a promise that never settles`,
    );
  }
  if (run.isOverflow) return specFailure("the spec produced too much data");
  const reply = readReply(run.stdout);
  if (!reply) return specFailure(describeCrash(run));
  if (!reply.ok) return { ok: false, issues: reply.issues };
  return parseSpec(reply.value);
};
