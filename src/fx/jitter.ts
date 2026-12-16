/**
 * Seeded visual jitter: a tiny LCG for the shapes of sparks, arcs and puffs. fx never uses
 * `Math.random` (CLAUDE.md: deterministic), and it never touches the rules' streams either, so a
 * replay looks the same every time and the rules' rng is never disturbed by drawing.
 */
export class Jitter {
  private s: number;

  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }

  reseed(seed: number): void {
    this.s = seed >>> 0 || 1;
  }

  /** 0 (inclusive) .. 1 (exclusive). */
  next(): number {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0;
    return this.s / 4294967296;
  }

  /** a .. b. */
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }

  /** -k .. k. */
  signed(k = 1): number {
    return (this.next() * 2 - 1) * k;
  }
}
