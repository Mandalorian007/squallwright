/**
 * The sky-flash governor (WCAG 2.3.1, a11y R2). Every source of sky light (bolts, the Engine's
 * strikes, a squall's marks, sheet lightning) asks for a flash through one `Flash`, and the
 * governor makes the island's light rise at most once per `FLASH_GAP` seconds:
 *
 * - The envelope is a smooth decay, `peak · (1 − a)²` over `FLASH_TIME` (no flicker: the
 *   engine's `lightningFlash` has a `cos 40a` term, ~6 Hz inside each strike).
 * - A flash may start only `FLASH_GAP` (0.5 s) after the previous onset, so at most two
 *   start in any second. A strike inside the gap extends the running flash instead: the light
 *   holds at its current level and decays again from there, but never rises.
 * - `scale` (reduced motion: `motionScale(0.5)`) multiplies the whole envelope.
 *
 * Pure and allocation-free: no engine, no DOM. `update(dt)` once per frame, read `value`.
 */

/** Seconds a flash takes to die away. */
export const FLASH_TIME = 0.45;
/**
 * The least time between two flash onsets. 0.34 s alone would allow three a second; 0.5 s holds
 * the sky to two, leaving room under WCAG's three for a local rise (a held bolt, sparks) that
 * the measured area sees but the governor does not.
 */
export const FLASH_GAP = 0.5;

export class Flash {
  /** Seconds since the last onset. */
  private since = Number.POSITIVE_INFINITY;
  /** Seconds into the current decay (an extension restarts it at the held level). */
  private age = Number.POSITIVE_INFINITY;
  private level = 0;
  private dur = FLASH_TIME;
  /** Onsets so far (tests and the dev panel). */
  onsets = 0;
  /** Strength multiplier: 1, or `motionScale(0.5)` under reduced motion. */
  scale = 1;
  /** The flash this frame, 0..1 (times `scale`). */
  value = 0;

  /** The light the envelope gives now, before `scale`. */
  private envelope(): number {
    if (!(this.age < this.dur)) return 0;
    const a = 1 - this.age / this.dur;
    return this.level * a * a;
  }

  /**
   * A strike wants a flash of `peak` (0..1) lasting `dur` seconds. Returns true when it started
   * a new flash, false when it only extended (or could not brighten) the running one.
   */
  trigger(peak: number, dur = FLASH_TIME): boolean {
    if (peak <= 0) return false;
    if (this.since >= FLASH_GAP) {
      this.since = 0;
      this.age = 0;
      this.level = peak;
      this.dur = dur;
      this.onsets++;
      this.value = peak * this.scale;
      return true;
    }
    // Inside the gap: hold the running light where it is and decay again from there, over
    // whichever is longer, the rest of this flash or the new one. Never brighter.
    const now = this.envelope();
    const rest = this.dur - this.age;
    this.level = now;
    this.age = 0;
    this.dur = Math.max(rest, Math.min(dur, FLASH_TIME));
    return false;
  }

  update(dt: number): void {
    this.since += dt;
    this.age += dt;
    this.value = this.envelope() * this.scale;
  }

  /** Seconds until a new flash may start (0 = now). */
  get wait(): number {
    return Math.max(0, FLASH_GAP - this.since);
  }

  clear(): void {
    this.since = Number.POSITIVE_INFINITY;
    this.age = Number.POSITIVE_INFINITY;
    this.level = 0;
    this.value = 0;
  }
}
