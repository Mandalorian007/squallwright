/**
 * The luminance-transient governor (WCAG 2.3.1, a11y R2; flash8). Every light that jumps up
 * and dies away goes through one `Flash`: the sky's wash (bolts, the Engine's strikes, a
 * squall's marks, sheet lightning) through `trigger`, and every local transient (a Bolt's
 * ground bloom and halo, chain arcs, contact stars, rings and spark bursts, a squall mark's
 * crackle) through `claim`. They share one onset clock, so the board brightens at most once per
 * `FLASH_GAP` seconds, wherever the light comes from:
 *
 * - The sky's envelope is a smooth decay, `peak · (1 − a)²` over `FLASH_TIME` (no flicker: the
 *   engine's `lightningFlash` has a `cos 40a` term, ~6 Hz inside each strike).
 * - An onset (a fresh flash, sky or local) may start only `FLASH_GAP` (0.5 s) after the last
 *   one, so at most two start in any second, leaving room under WCAG's three for drift the
 *   governor cannot see (rain, a unit's hit tint).
 * - Anything asking within `FLASH_MERGE` of an onset joins it at full strength: the parts of
 *   one blow (the bolt, its contact star and sparks, every link of a chain beat, the squall's
 *   other strikes) rise together as one flash, not several.
 * - Later inside the gap the sky holds (its light stays where it is and decays again from
 *   there, never rising), and a local transient burns at `FLASH_HELD` of full: still plainly
 *   there, but its rise in a flash-sized area stays under WCAG's 0.1 relative luminance.
 *   Ambient crackle (`claim(true)`) never takes an onset and always burns held.
 * - Ambient sky light (random sheet lightning, `trigger(peak, dur, true)`) yields to a blow: a
 *   strike or a Bolt that lands inside an ambient flash's gap takes over with an onset of its
 *   own (the blow is what the player must see), but only when the onset before the ambient one
 *   is a second old, and the next onset then waits until a second after the ambient one. So
 *   any second still holds at most two onsets.
 * - `scale` (reduced motion: `motionScale(0.5)`) multiplies the sky's envelope.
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
/** Requests this soon after an onset are part of the same blow: they join its flash. */
export const FLASH_MERGE = 0.08;
/**
 * A transient's strength inside the gap. Measured with a flash-rate probe at 844×390 (the a11y
 * spec's sampling): a full chain beat lifts a flash-sized area by 0.25–0.4 relative luminance,
 * and four bolts landing together by ~0.3. Additive HDR light reads far brighter than its
 * number on a dark board (at 0.1 a held bolt column still lifted it by 0.1, at 0.05 by 0.07),
 * so held light is a trace: a bolt is a faint column, an arc a thin line with no bloom, and
 * the rise stays under 0.06.
 */
export const FLASH_HELD = 0.03;

export class Flash {
  /** Seconds since the last onset. */
  private since = Number.POSITIVE_INFINITY;
  /** Seconds from the onset before the last one to the last one. */
  private prior = Number.POSITIVE_INFINITY;
  /** Extra seconds the next onset waits past `FLASH_GAP` (after a takeover). */
  private extra = 0;
  /** True while the last onset was ambient (sheet lightning): a blow may take it over. */
  private ambient = false;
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
   * May a new onset start now? `ambient`: the asker is ambient itself (it never takes over).
   * Starts it if so (the shared clock), returns false otherwise.
   */
  private onset(ambient: boolean): boolean {
    if (this.since >= FLASH_GAP + this.extra) {
      this.prior = this.since;
      this.extra = 0;
    } else if (!ambient && this.ambient && this.prior + this.since >= 1) {
      // A blow takes over an ambient flash: the next onset waits until a second after it.
      this.extra = FLASH_GAP - this.since;
      this.prior = this.since;
    } else return false;
    this.since = 0;
    this.ambient = ambient;
    this.onsets++;
    return true;
  }

  /**
   * A strike wants a flash of `peak` (0..1) lasting `dur` seconds; `ambient` for far-off sheet
   * lightning, which yields to a blow. Returns true when it started a new flash or joined the
   * one just begun, false when it only extended (or could not brighten) the running one.
   */
  trigger(peak: number, dur = FLASH_TIME, ambient = false): boolean {
    if (peak <= 0) return false;
    const join = this.since < FLASH_MERGE;
    if (join || this.onset(ambient)) {
      // A fresh flash, or part of the blow that just began (a local onset, another strike of
      // the same beat): the sky rises with it, as one flash.
      if (!join || this.envelope() < peak) {
        this.age = 0;
        this.level = peak;
        this.dur = dur;
        this.value = peak * this.scale;
      }
      if (join && !ambient) this.ambient = false;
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

  /**
   * A local transient wants to start now (a bolt's bloom, an arc, a contact burst). Returns its
   * strength: 1 when it starts a fresh flash or joins the one just begun, `FLASH_HELD` inside
   * the gap. `ambient`: a decoration that never takes an onset (always held unless joining).
   */
  claim(ambient = false): number {
    if (this.since < FLASH_MERGE) {
      if (!ambient) this.ambient = false;
      return 1;
    }
    return !ambient && this.onset(false) ? 1 : FLASH_HELD;
  }

  update(dt: number): void {
    this.since += dt;
    this.age += dt;
    this.value = this.envelope() * this.scale;
  }

  /** Seconds until a new flash may start (0 = now). */
  get wait(): number {
    return Math.max(0, FLASH_GAP + this.extra - this.since);
  }

  clear(): void {
    this.since = Number.POSITIVE_INFINITY;
    this.prior = Number.POSITIVE_INFINITY;
    this.extra = 0;
    this.ambient = false;
    this.age = Number.POSITIVE_INFINITY;
    this.level = 0;
    this.value = 0;
  }
}
