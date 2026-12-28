/**
 * hook28: the one wall clock. The shell asks `now()` for the date (today's squall, the daily
 * streak, the time to the next storm); the rules never do. A test sets a fake clock with
 * `setClock` and puts the real one back with `setClock(null)`.
 */
let fake: (() => number) | null = null;

/** Milliseconds since the epoch, from the fake clock when one is set. */
export function nowMs(): number {
  return fake ? fake() : Date.now();
}

/** The time now. */
export function now(): Date {
  return new Date(nowMs());
}

/** Tests: read the time from `fn` (a number is a fixed time); null puts the real clock back. */
export function setClock(fn: (() => number) | number | null): void {
  fake = typeof fn === 'number' ? () => fn : fn;
}
