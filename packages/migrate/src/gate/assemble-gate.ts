import type { GateCheck, GateResult } from "@arch/schema";

const feedbackOf = (checks: readonly GateCheck[]): string =>
  checks
    .filter((entry) => !entry.ok)
    .map((entry) =>
      [`- ${entry.name}: ${entry.summary}`, ...entry.details.map((line) => `    ${line}`)].join(
        "\n",
      ),
    )
    .join("\n");

/** Puts the checks together: the task passes only when every check did, and the feedback is what failed. */
export const assembleGate = (checks: readonly GateCheck[]): GateResult => {
  const passed = checks.every((entry) => entry.ok);
  return {
    passed,
    checks: [...checks],
    feedback: passed ? "" : `The task did not pass arch's checks:\n${feedbackOf(checks)}`,
  };
};
