// How many AI requests are on their way in this tab, counted around the calls of ./client. Account sync reads it before
// it reloads the page by itself (core/cloud/quietApply.ts): the answer would be lost, and may be billed again. No imports.

let running = 0;

/** Runs one AI call and counts it until it ends, whatever way (an answer, an error, an abort, a timeout). */
export async function whileAiRuns<T>(call: () => Promise<T>): Promise<T> {
  running++;
  try {
    return await call();
  } finally {
    running--;
  }
}

export const aiRunning = (): boolean => running > 0;
