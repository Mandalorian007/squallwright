// Seedable, forkable, serialisable RNG for the rules engine (contract C3, docs/architecture.md).
//
// - Generator: sfc32 (Chris Doty-Humphrey's Small Fast Counter, 32-bit). Four uint32 words of
//   state, period >= 2^32, passes PractRand to many TB. Pure 32-bit integer maths, so the same
//   seed gives the same stream in every JS engine.
// - Seeding: strings are hashed with FNV-1a (32-bit); the 32-bit seed is expanded to four words
//   with splitmix32, then 12 outputs are discarded.
// - State is a plain object of four numbers: JSON- and structuredClone-safe. Functions that draw
//   mutate the state object in place; the rules engine always works on its own clone.
// - No Math.random, no Date, no imports.

/** The full generator state. Plain data: store it in BattleState, save it, clone it. */
export interface RngState {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** FNV-1a 32-bit hash of a string (UTF-16 code units). Returns an unsigned 32-bit integer. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function splitmix32(x: number): [number, number] {
  const next = (x + 0x9e3779b9) | 0;
  let z = next;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  z ^= z >>> 16;
  return [next, z >>> 0];
}

function fromWord(seed: number): RngState {
  let x = seed | 0;
  const w: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [nx, out] = splitmix32(x);
    x = nx;
    w.push(out);
  }
  const st: RngState = { a: w[0] ?? 0, b: w[1] ?? 0, c: w[2] ?? 0, d: w[3] ?? 1 };
  for (let i = 0; i < 12; i++) nextU32(st);
  return st;
}

/** Create a generator from a string or a number. Numbers are truncated to uint32. */
export function createRng(seed: string | number): RngState {
  return fromWord(typeof seed === 'string' ? hashString(seed) : seed >>> 0);
}

/** Next uint32 (0 .. 2^32-1). Advances `st` in place. */
export function nextU32(st: RngState): number {
  const a = st.a | 0;
  const b = st.b | 0;
  const c = st.c | 0;
  const d = st.d | 0;
  const t = (((a + b) | 0) + d) | 0;
  st.d = (d + 1) | 0;
  st.a = b ^ (b >>> 9);
  st.b = (c + (c << 3)) | 0;
  const cr = (c << 21) | (c >>> 11);
  st.c = (cr + t) | 0;
  return t >>> 0;
}

/** Float in [0, 1). Advances `st`. */
export function nextFloat(st: RngState): number {
  return nextU32(st) / 4294967296;
}

/** Integer in [min, max], both inclusive. Requires min <= max and max - min < 2^32. */
export function nextInt(st: RngState, min: number, max: number): number {
  if (max < min) throw new RangeError(`nextInt: max ${max} < min ${min}`);
  const span = max - min + 1;
  return min + Math.floor((nextU32(st) / 4294967296) * span);
}

/** Uniform pick from a non-empty array. Advances `st` by exactly one draw. */
export function pick<T>(st: RngState, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('pick: empty array');
  return items[nextInt(st, 0, items.length - 1)] as T;
}

/** Weighted pick. Weights must be >= 0 with a positive sum. One draw. */
export function pickWeighted<T>(st: RngState, items: readonly { item: T; weight: number }[]): T {
  let total = 0;
  for (const it of items) total += it.weight;
  if (!(total > 0)) throw new RangeError('pickWeighted: weights sum to 0');
  let r = nextFloat(st) * total;
  for (const it of items) {
    r -= it.weight;
    if (r < 0) return it.item;
  }
  return (items[items.length - 1] as { item: T }).item;
}

/** Fisher-Yates shuffle in place (from the last index down). Returns the same array. */
export function shuffle<T>(st: RngState, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = nextInt(st, 0, i);
    const tmp = items[i] as T;
    items[i] = items[j] as T;
    items[j] = tmp;
  }
  return items;
}

/**
 * Derive an independent child stream from `parent` and a label. Does NOT advance the parent:
 * the same parent state and label always give the same child.
 */
export function fork(parent: RngState, label: string): RngState {
  const h = hashString(label);
  const mixed = (parent.a ^ Math.imul(parent.b, 0x9e3779b1) ^ (parent.c >>> 3) ^ parent.d ^ h) | 0;
  const child = fromWord(mixed);
  child.a ^= parent.c;
  child.b ^= h;
  for (let i = 0; i < 12; i++) nextU32(child);
  return child;
}

/** Copy of a state (cheap; same as structuredClone). */
export function cloneRng(st: RngState): RngState {
  return { a: st.a, b: st.b, c: st.c, d: st.d };
}

/**
 * The Daily Squall seed string for a UTC calendar date (D-006). Takes the date string, not a Date,
 * so the rules never read the clock: the caller formats today's UTC date.
 */
export function dailySeed(utcDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(utcDate)) throw new RangeError(`dailySeed: bad date ${utcDate}`);
  return `squallwright-daily:v1:${utcDate}`;
}
