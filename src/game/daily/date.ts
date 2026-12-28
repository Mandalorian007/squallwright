// UTC calendar dates for the Daily Squall. The squall turns over at 00:00 UTC, so every wright
// faces the same storm on the same day wherever they are (docs/research/stormwatch.md). Only the
// shell reads the clock: everything else takes a 'YYYY-MM-DD' key.

export const DAY_MS = 86_400_000;
const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The first Daily Squall: squall #1. */
export const FIRST_SQUALL = '2026-12-15';

/** True for a real calendar date written 'YYYY-MM-DD' (2026-02-30 is not one). */
export function isDateKey(s: string): boolean {
  const m = KEY.exec(s);
  if (!m) return false;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/** The UTC date of a moment, 'YYYY-MM-DD'. */
export function utcDateKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Whole days since 1970-01-01 (UTC). Throws on a bad key. */
export function dayIndex(key: string): number {
  if (!isDateKey(key)) throw new RangeError(`not a date: ${key}`);
  const m = KEY.exec(key) as RegExpExecArray;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS);
}

/** The date `n` days after `key` (negative for before). */
export function addDays(key: string, n: number): string {
  return new Date((dayIndex(key) + n) * DAY_MS).toISOString().slice(0, 10);
}

/** The squall's number: 1 on FIRST_SQUALL, counting up a day at a time (0 or less before it). */
export function squallNumber(key: string): number {
  return dayIndex(key) - dayIndex(FIRST_SQUALL) + 1;
}

/** Milliseconds from `now` until the next squall (the next 00:00 UTC). */
export function msUntilNextSquall(now: Date): number {
  const t = now.getTime();
  return (Math.floor(t / DAY_MS) + 1) * DAY_MS - t;
}
