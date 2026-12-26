/**
 * The title's sky flash and its timing, held to the flash limit (WCAG 2.3.1; docs/archive/workstreams/
 * a11y.md R2): at most two onsets a second by construction (the battle's gap, D-026), and each a
 * smooth monotone decay with no flicker. Plain arithmetic, no engine: tested in Node.
 *
 *   FlashGovernor  one envelope: `trigger(k)` starts a flash unless one started under
 *                  FLASH_GAP seconds ago (then it is dropped: no retrigger, no step up);
 *                  `value` is k·(1 - age/FLASH_DECAY)², 0 after.
 *   StrikeClock    when the next bolt falls: a long gap (seconds), sometimes a quick second
 *                  strike, always at least FLASH_GAP apart.
 */

import { FLASH_GAP } from '../../fx/flash';

/**
 * No new flash may start sooner than this after the last onset: the one gap the whole game uses
 * (src/fx/flash.ts, 0.5 s, D-026), so the title can't flash faster than a battle.
 */
export { FLASH_GAP };
/** A flash decays to nothing over this long. */
export const FLASH_DECAY = 0.45;

export class FlashGovernor {
  private age = Number.POSITIVE_INFINITY;
  private peak = 0;
  /** The flash this frame, 0..peak. */
  value = 0;
  /** How many flashes have started (for probes and tests). */
  onsets = 0;

  /** Start a flash of strength `k` (0..1). False when the gap since the last onset is too short. */
  trigger(k: number): boolean {
    if (this.age < FLASH_GAP) return false;
    this.age = 0;
    this.peak = k;
    this.value = k;
    this.onsets++;
    return true;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= FLASH_DECAY) {
      this.value = 0;
      return;
    }
    const k = 1 - this.age / FLASH_DECAY;
    this.value = this.peak * k * k;
  }

  /** Seconds since the last onset (Infinity before the first). */
  get sinceOnset(): number {
    return this.age;
  }
}

/** A small seeded generator (mulberry32): the strike timing is the same every visit. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StrikeTiming {
  /** The first strike, seconds after the art is up (soon: the title sells in two seconds). */
  first: number;
  /** The gap between strikes, seconds (uniform in [min, max]). */
  gapMin: number;
  gapMax: number;
  /** Chance a strike is followed by a quick second one, and that one's delay. */
  doubleChance: number;
  doubleMin: number;
  doubleMax: number;
}

export const STRIKES: StrikeTiming = {
  first: 1.4,
  gapMin: 3.6,
  gapMax: 7.5,
  doubleChance: 0.3,
  doubleMin: 0.6,
  doubleMax: 0.85,
};

export class StrikeClock {
  private wait: number;
  private readonly rand: () => number;

  constructor(
    seed = 7,
    private readonly t: StrikeTiming = STRIKES,
  ) {
    this.rand = seeded(seed);
    this.wait = t.first;
  }

  /** Step by `dt`; true when a strike falls this step. */
  step(dt: number): boolean {
    this.wait -= dt;
    if (this.wait > 0) return false;
    const t = this.t;
    const double = this.rand() < t.doubleChance;
    const gap = double
      ? t.doubleMin + (t.doubleMax - t.doubleMin) * this.rand()
      : t.gapMin + (t.gapMax - t.gapMin) * this.rand();
    this.wait = Math.max(FLASH_GAP, gap);
    return true;
  }

  /** Seconds until the next strike. */
  get next(): number {
    return this.wait;
  }

  /** A uniform number in [0, 1) from the same stream (where the strike lands). */
  random(): number {
    return this.rand();
  }
}
