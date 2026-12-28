/**
 * Impact core (wave 7 "Stormlit", lane impact7; spec docs/research/feel7-combat.md §2a).
 * One place that makes a blow land: hit-stop (the board and the fx layer freeze together),
 * a white flash and squash on the target (red on a hurt wright, rime blue on ice), and a
 * directional camera kick in view space (it replaced the CSS canvas shake).
 *
 * STABLE API (other lanes call these; keep the signatures):
 *
 *   import { impact } from '../render/impact';
 *
 *   impact.hit({ unit, dmg, kill, boss, hero, kind, dir, chained?, colour? }): number
 *     The whole recipe for one blow: stop + kick + flash + squash, scaled by the spec's table
 *     (`hitStopMs`, `kickPx`). Returns the hit-stop it added, seconds. `kind` is 'hit'
 *     (default), 'bump', 'shatter', 'house' or 'death'; `dir` is the blow's direction in
 *     board tiles (target − source, e.g. {x: 1, y: 0}), or null for straight down (lightning).
 *     Playback already calls it for every damage, bump, shatter, house hit and boss death;
 *     fx lanes call it only for blows playback does not see.
 *   impact.stop(ms): void          Hold the board and fx clocks `ms` (sums, capped at 250 ms).
 *   impact.kick(dx, dy, px, ms?)   Camera kick along screen dir (dx, dy) (CSS px, +y down),
 *                                  `px` peak, `ms` long (default 160). Kicks overlapping take
 *                                  the larger, they never sum.
 *   impact.flash(unit, colour, ms?) Flash a unit: 'white' | 'hurt' | 'rime' | [r, g, b] linear.
 *   impact.squash(unit): void      The 180 ms squash-and-stretch on a unit's root.
 *   impact.slow(ms, k?): void      hook28: run the board and fx clocks at `k` speed (default 0.3)
 *                                  for `ms` of wall time (a signature moment). Never stacks:
 *                                  the longer one wins.
 *   impact.held(dt): number        The dt a layer should advance this frame (0 during a stop):
 *                                  the fx layer passes its dt through this, so sparks freeze too.
 *   impact.frozen: boolean         A hit-stop is holding right now.
 *
 * Reduced motion (`impact.reduced`, set by the board layer): no stop, kick or squash; a flash
 * becomes a 200 ms half-strength colour tint (the information stays).
 *
 * Cost: no allocation per hit, no draws (a flash is a per-instance tint, a kick is two floats
 * in the projection). The board layer binds the target when it is made, and unbinds on dispose.
 */

/** A flash colour: named, or linear RGB. */
export type ImpactColour = 'white' | 'hurt' | 'rime' | readonly [number, number, number];

export type HitKind = 'hit' | 'bump' | 'slam' | 'shatter' | 'house' | 'death';

export interface HitSpec {
  /** The unit struck (flash + squash), or null for a tile (a house). */
  unit?: string | null;
  /** HP lost (0 for a bump that only nudges). */
  dmg?: number;
  /** The blow kills. */
  kill?: boolean;
  /** The target is a boss (2×2). */
  boss?: boolean;
  /** The target is a wright (a hurt hero: red flash). */
  hero?: boolean;
  kind?: HitKind;
  /** Board-tile direction of the blow (target − source); null/absent: straight down. */
  dir?: { x: number; y: number } | null;
  /** A later chain depth: a short stop only. */
  chained?: boolean;
  /** Override the flash colour (default: white, 'hurt' on a hero, 'rime' on a shatter). */
  colour?: ImpactColour;
  /**
   * hurl12: a slam into the storm wall at the board's edge (the hurl's most common kill): the
   * strongest tier there is, a longer stop and the hardest kick, so the wall lands like a wall.
   */
  wall?: boolean;
}

/** What the board layer does for impact (bound by render/index.ts). */
export interface ImpactTarget {
  /** Screen direction (CSS px, +y down) of a board-tile direction. */
  screenDir(dx: number, dy: number, out: { x: number; y: number }): void;
  kick(dx: number, dy: number, px: number, ms: number): void;
  flash(unit: string, rgb: readonly [number, number, number], k: number, ms: number): void;
  squash(unit: string): void;
  /** bossfeel15: a short camera push-in on board tile (x, y) for `ms` (a boss's fall). */
  push?(x: number, y: number, ms: number): void;
}

/** The most hit-stop held at once, seconds (a five-kill chain doesn't stall). */
export const MAX_HOLD = 0.25;
/** hook28: a slow-down's default speed, and the longest one may run, wall seconds. */
export const SLOW_K = 0.3;
export const MAX_SLOW = 0.6;
/** hurl12: a storm-wall slam's stop, ms, and its kick, CSS px (above a boss's fall, 14). */
export const WALL_STOP = 140;
export const WALL_KICK = 16;
/** A later chain depth's stop, ms. */
const CHAIN_STOP = 40;

/** Hit-stop for a blow, ms (feel7 §2a A1). */
export function hitStopMs(h: HitSpec): number {
  const kind = h.kind ?? 'hit';
  if (h.chained) return CHAIN_STOP;
  let ms: number;
  // fx8: a bump is a collision, not a tap: a longer stop and a harder kick than a 1-damage hit.
  if (kind === 'bump') ms = 100;
  // fx11 (kit11 hurl): a thrown unit meeting a wall or another unit: the hardest collision.
  else if (kind === 'slam') ms = h.wall ? WALL_STOP : 120;
  else if (kind === 'shatter') ms = 110;
  // beat9 (critic8 P1): a house hit is the Drowned turn's main event: it lands like a bump.
  else if (kind === 'house') ms = 90;
  else if (kind === 'death') ms = 80;
  else if (h.hero) ms = 90;
  else {
    const d = h.dmg ?? 1;
    ms = d <= 0 ? 0 : d === 1 ? 50 : d === 2 ? 70 : 90;
  }
  if (h.kill && kind !== 'death') ms += 30;
  if (h.boss) ms += 60;
  return ms;
}

/** Camera kick peak for a blow, CSS px (feel7 §2a A3). */
export function kickPx(h: HitSpec): number {
  const kind = h.kind ?? 'hit';
  if (kind === 'death') return h.boss ? 14 : 4;
  if (h.boss) return 10;
  if (kind === 'bump') return 8;
  // fx11: a hurl's slam kicks the camera harder than any single blow but a boss's fall.
  if (kind === 'slam') return h.wall ? WALL_KICK : 12;
  if (kind === 'house') return 9; // beat9: the board jolts with the house
  // fx11 (kit11 lance): a shattering kill (the lance's 5) kicks like Bolt's kill, not softer.
  if (kind === 'shatter') return h.kill ? 10 : (h.dmg ?? 0) >= 5 ? 8 : 6;
  if (h.hero) return 6;
  const d = h.dmg ?? 1;
  let px = d <= 1 ? 3 : d === 2 ? 5 : 7;
  if (h.kill) px += 3;
  return px;
}

/** The kick's length for a peak, ms: 120 small → 220 big. */
export function kickMs(px: number): number {
  return Math.round(Math.min(220, Math.max(120, 100 + px * 9)));
}

/**
 * The kick's offset factor `t` seconds into a kick of `ms`: one overshoot,
 * e^(−t/τ)·cos(2πt/period), period = ms × 0.8, τ = ms / 3. 0 once over.
 */
export function kickAt(t: number, ms: number): number {
  const s = ms / 1000;
  if (t < 0 || t >= s) return 0;
  const k = Math.exp(-t / (s / 3)) * Math.cos((2 * Math.PI * t) / (s * 0.8));
  // Ease the tail to exactly 0 at the end (no pop as it stops).
  return k * Math.min(1, (s - t) / (s * 0.25));
}

const COLOURS: Record<'white' | 'hurt' | 'rime', readonly [number, number, number]> = {
  white: [1, 1, 1],
  hurt: [1, 0.06, 0.03],
  rime: [0.55, 0.85, 1],
};

export class Impact {
  /** Reduced motion: no stop, kick or squash; flashes become a soft tint. */
  reduced = false;
  private target: ImpactTarget | null = null;
  private hold = 0;
  /** Held this frame (since `frame()`), seconds. */
  private heldNow = 0;
  /** hook28: wall seconds of slow motion left, and the speed the clocks run at meanwhile. */
  private slowLeft = 0;
  private slowK = 1;
  private readonly dir = { x: 0, y: 0 };

  bind(t: ImpactTarget | null): void {
    this.target = t;
    if (!t) this.reset();
  }

  isBound(t: ImpactTarget): boolean {
    return this.target === t;
  }

  /** Drop any hold (a sync, a skip). */
  reset(): void {
    this.hold = 0;
    this.heldNow = 0;
    this.slowLeft = 0;
  }

  /** fix29b: drop any hold but let a slow-down run out (a settle's sync). */
  settle(): void {
    this.hold = 0;
    this.heldNow = 0;
  }

  get frozen(): boolean {
    return this.hold > 0 || this.heldNow > 0;
  }

  /** Seconds of stop still to hold. */
  get pending(): number {
    return this.hold;
  }

  stop(ms: number): void {
    if (this.reduced || !(ms > 0)) return;
    this.hold = Math.min(MAX_HOLD, this.hold + ms / 1000);
  }

  /**
   * hook28: slow the board and fx clocks to `k` of their speed for `ms` of wall time. No
   * allocation; nothing under reduced motion. A second call while one runs keeps the longer.
   */
  slow(ms: number, k = SLOW_K): void {
    if (this.reduced || !(ms > 0)) return;
    this.slowLeft = Math.min(MAX_SLOW, Math.max(this.slowLeft, ms / 1000));
    this.slowK = Math.min(1, Math.max(0.05, k));
  }

  /** hook28: a slow-down is running. */
  get slowed(): boolean {
    return this.slowLeft > 0;
  }

  kick(dx: number, dy: number, px: number, ms = 160): void {
    if (this.reduced || !this.target || !(px > 0)) return;
    const l = Math.hypot(dx, dy);
    if (l < 1e-6) this.target.kick(0, 1, px, ms);
    else this.target.kick(dx / l, dy / l, px, ms);
  }

  /** bossfeel15: push the camera in on tile (x, y) for `ms`, then back. None under reduced motion. */
  push(x: number, y: number, ms: number): void {
    if (this.reduced || !this.target?.push) return;
    this.target.push(x, y, ms);
  }

  flash(unit: string, colour: ImpactColour, ms = 120): void {
    if (!this.target) return;
    const rgb = typeof colour === 'string' ? COLOURS[colour] : colour;
    if (this.reduced) this.target.flash(unit, rgb, 0.5, 200);
    else this.target.flash(unit, rgb, 1, ms);
  }

  squash(unit: string): void {
    if (this.reduced || !this.target) return;
    this.target.squash(unit);
  }

  hit(h: HitSpec): number {
    const before = this.hold;
    this.stop(hitStopMs(h));
    const t = this.target;
    if (t) {
      const px = kickPx(h);
      const d = this.dir;
      if (h.dir && (h.dir.x !== 0 || h.dir.y !== 0)) t.screenDir(h.dir.x, h.dir.y, d);
      else {
        d.x = 0;
        d.y = 1;
      }
      this.kick(d.x, d.y, h.chained ? px * 0.6 : px, kickMs(px));
      if (h.unit && (h.kind ?? 'hit') !== 'death') {
        this.flash(h.unit, h.colour ?? (h.hero ? 'hurt' : h.kind === 'shatter' ? 'rime' : 'white'));
        this.squash(h.unit);
      }
    }
    return this.hold - before;
  }

  /** Start of a frame (the board layer's update): forget last frame's held time. */
  frame(): void {
    this.heldNow = 0;
  }

  /** Consume up to `dt` of the stop: returns what is left to advance (the board's clock). */
  consume(dt: number): number {
    if (dt <= 0) return dt;
    if (this.hold > 0) {
      const h = Math.min(this.hold, dt);
      this.hold -= h;
      this.heldNow += h;
      dt -= h;
    }
    // hook28: slow motion: of the time left, only `slowK` of the slowed part advances.
    if (this.slowLeft > 0 && dt > 0) {
      const s = Math.min(this.slowLeft, dt);
      this.slowLeft -= s;
      const lost = s * (1 - this.slowK);
      this.heldNow += lost;
      dt -= lost;
    }
    return dt;
  }

  /** The dt another layer (fx) should advance this frame: the board's, less what was held. */
  held(dt: number): number {
    return Math.max(0, dt - this.heldNow);
  }
}

/** The live board's impact (one board at a time, like the floaters' `live`). */
export const impact = new Impact();
