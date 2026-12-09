export type DoctorLevel = "ok" | "warn" | "fail";
export type DoctorCheck = { name: string; level: DoctorLevel; message: string; hint?: string };

export type DoctorProbes = {
  nodeVersion: string;
  /** Every executable called `arch` on PATH, in the order the shell finds them. */
  archOnPath: string[];
  gitVersion: string | undefined;
  insideRepo: boolean;
  /** Provider profiles with what detecting them found. */
  providers: { name: string; isDefault: boolean; installed: boolean; version?: string }[];
  isArchIgnored: boolean | undefined;
  spec: "missing" | "invalid" | "ok";
  facts: "missing" | "invalid" | "fresh" | "stale";
};

const MIN_NODE = 24;
const MACOS_ARCH = "/usr/bin/arch";

const node = (version: string): DoctorCheck => {
  const major = Number(version.replace(/^v/, "").split(".")[0]);
  return major >= MIN_NODE
    ? { name: "node", level: "ok", message: `Node ${version}` }
    : {
        name: "node",
        level: "fail",
        message: `Node ${version}; arch needs ${MIN_NODE} or newer`,
        hint: "Upgrade Node, then run arch again.",
      };
};

const git = (probes: DoctorProbes): DoctorCheck =>
  probes.gitVersion === undefined
    ? {
        name: "git",
        level: "fail",
        message: "git is not installed",
        hint: "arch migrates in git worktrees; install git.",
      }
    : probes.insideRepo
      ? { name: "git", level: "ok", message: probes.gitVersion }
      : {
          name: "git",
          level: "fail",
          message: `${probes.gitVersion}, but this folder is not inside a git repository`,
          hint: "Run git init and make a first commit.",
        };

const shadowing = (archOnPath: string[]): DoctorCheck => {
  const first = archOnPath[0];
  if (first === undefined) {
    return {
      name: "command",
      level: "warn",
      message: "arch is not on PATH",
      hint: "Add ~/.local/bin to PATH, or open a new terminal after installing.",
    };
  }
  return first === MACOS_ARCH
    ? {
        name: "command",
        level: "fail",
        message: `${MACOS_ARCH} (the macOS tool that prints the CPU type) comes first on PATH and hides this arch`,
        hint: "Put ~/.local/bin before /usr/bin in PATH.",
      }
    : { name: "command", level: "ok", message: first };
};

const providers = (probes: DoctorProbes): DoctorCheck => {
  const ready = probes.providers.filter((provider) => provider.installed);
  if (probes.providers.length === 0) {
    return {
      name: "providers",
      level: "fail",
      message: "no provider is set up",
      hint: "Run arch providers add.",
    };
  }
  if (ready.length === 0) {
    return {
      name: "providers",
      level: "fail",
      message: `none of ${probes.providers.map((provider) => provider.name).join(", ")} is installed`,
      hint: "Install the agent CLI, then run arch providers list.",
    };
  }
  const missing = probes.providers.filter((provider) => !provider.installed);
  return {
    name: "providers",
    level: missing.length > 0 ? "warn" : "ok",
    message: `${ready.map((provider) => provider.name).join(", ")} ready${
      missing.length > 0
        ? `; ${missing.map((provider) => provider.name).join(", ")} not installed`
        : ""
    }`,
  };
};

const ignored = (isArchIgnored: boolean | undefined): DoctorCheck =>
  isArchIgnored === undefined
    ? { name: "state", level: "ok", message: "no repository to check .arch in" }
    : isArchIgnored
      ? { name: "state", level: "ok", message: ".arch is ignored by git" }
      : {
          name: "state",
          level: "warn",
          message: ".arch is not ignored; run state and worktrees would show as changes",
          hint: "Add .arch to .gitignore.",
        };

const project = (probes: DoctorProbes): DoctorCheck[] => {
  const spec: DoctorCheck =
    probes.spec === "ok"
      ? { name: "spec", level: "ok", message: "arch/spec.js is valid" }
      : probes.spec === "invalid"
        ? {
            name: "spec",
            level: "fail",
            message: "arch/spec.js is invalid",
            hint: "Run arch check for the problems.",
          }
        : { name: "spec", level: "warn", message: "no arch/spec.js yet", hint: "Run arch init." };
  const facts: DoctorCheck =
    probes.facts === "fresh"
      ? { name: "facts", level: "ok", message: "arch/facts.json matches the files" }
      : probes.facts === "stale"
        ? {
            name: "facts",
            level: "warn",
            message: "arch/facts.json is behind the code",
            hint: "Run arch scan.",
          }
        : probes.facts === "invalid"
          ? {
              name: "facts",
              level: "fail",
              message: "arch/facts.json cannot be read",
              hint: "Run arch scan --all.",
            }
          : {
              name: "facts",
              level: "warn",
              message: "no arch/facts.json yet",
              hint: "Run arch scan.",
            };
  return [spec, facts];
};

export const doctorChecks = (probes: DoctorProbes): DoctorCheck[] => [
  node(probes.nodeVersion),
  git(probes),
  shadowing(probes.archOnPath),
  providers(probes),
  ignored(probes.isArchIgnored),
  ...project(probes),
];

/** Every executable `name` in a PATH value, in lookup order, without repeats. */
export const executablesOnPath = (
  name: string,
  pathValue: string,
  separator: string,
  isExecutable: (path: string) => boolean,
): string[] => {
  const found = pathValue
    .split(separator)
    .filter((dir) => dir !== "")
    .map((dir) => `${dir.replace(/\/$/, "")}/${name}`)
    .filter(isExecutable);
  return [...new Set(found)];
};
