export const REPLY_MARKER = "ARCH_SPEC_REPLY ";

const LOADER_BODY = `
import { pathToFileURL } from "node:url";

const MAX_ISSUES = 20;
const specPath = process.argv[1];
const label = process.argv[2];
const issues = [];

const report = (path, message) => {
  if (issues.length < MAX_ISSUES) issues.push({ path, message });
};

const childPath = (path, key) => {
  if (typeof key === "number") return path + "[" + key + "]";
  return path === "" ? String(key) : path + "." + String(key);
};

const isPlainObject = (value) => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const walk = (value, path, ancestors) => {
  if (value === null || typeof value === "boolean" || typeof value === "string") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) report(path, "numbers must be finite");
    return;
  }
  if (typeof value === "undefined") return report(path, "undefined is not data; remove the key");
  if (typeof value === "function") {
    return report(path, "functions are not allowed; a spec is data, not code");
  }
  if (typeof value !== "object") return report(path, typeof value + " values are not allowed");
  if (ancestors.includes(value)) return report(path, "circular reference");
  const next = [...ancestors, value];
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (index in value) walk(value[index], childPath(path, index), next);
      else report(childPath(path, index), "array holes are not allowed");
    }
    return;
  }
  if (!isPlainObject(value)) {
    const name = value.constructor ? value.constructor.name : "this object";
    return report(path, name + " instances are not allowed; use plain objects and arrays");
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "symbol") {
      report(path, "symbol keys are not allowed");
      continue;
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor.get || descriptor.set) {
      report(childPath(path, key), "getters and setters are not allowed");
      continue;
    }
    walk(descriptor.value, childPath(path, key), next);
  }
};

const finish = (reply) => {
  process.stdout.write("\\n" + MARKER + JSON.stringify(reply) + "\\n", () => process.exit(0));
};

const firstLine = (text) => String(text).split("\\n")[0];

try {
  const loaded = await import(pathToFileURL(specPath).href);
  if (!("default" in loaded)) {
    finish({
      ok: false,
      issues: [{ path: "", message: "the " + label + " must export default the " + label + " object" }],
    });
  } else {
    walk(loaded.default, "", []);
    finish(issues.length > 0 ? { ok: false, issues } : { ok: true, value: loaded.default });
  }
} catch (error) {
  const text = firstLine(error && error.message ? error.message : error);
  const message =
    error && error.code === "ERR_ACCESS_DENIED"
      ? "the " + label + " may only read files in its own folder and may not run processes or threads: " + text
      : "the " + label + " failed to load: " + text;
  finish({ ok: false, issues: [{ path: "", message }] });
}
`;

export const LOADER_SOURCE = `const MARKER = ${JSON.stringify(REPLY_MARKER)};\n${LOADER_BODY}`;
