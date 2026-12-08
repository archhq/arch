const POLL_MS = 5;
const TIMEOUT_MS = 5000;

export const until = async (frame: () => string | undefined, text: string): Promise<string> => {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const current = frame() ?? "";
    if (current.includes(text)) return current;
    if (Date.now() > deadline) throw new Error(`timed out waiting for "${text}" in:\n${current}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
};
