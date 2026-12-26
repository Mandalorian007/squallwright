// How hard the long random-play and soak tests push (gatefast). The default run plays enough
// seeds to keep every invariant and every map in play and stays inside its timeout on a loaded
// machine (their timeouts are literal and generous: a test at load 30 runs 3–4× slower than
// alone); `DEEP=1` (`pnpm test:deep`, which the full `pnpm gate` runs) plays the full counts.
// Read through globalThis: src/rules is compiled with no Node types.

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;

/** True under `DEEP=1`: the full-count run. */
export const DEEP = env?.DEEP === '1';

/** `full` under `DEEP=1`, else `quick`. */
export const depth = (quick: number, full: number): number => (DEEP ? full : quick);
