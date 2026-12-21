/**
 * Tile-to-tile charge arcs, built by hand: the engine's `Lightning` only strikes from the sky
 * (render spike gotcha 1). Each arc is a jagged polyline of thin glowing boxes, re-jagged every
 * 50 ms, bright for a beat and then dying back. A "pull" arc slides its tail into its head: a
 * Siphon drinking the chain. Fixed pool, no allocation per frame.
 *
 * Each arc asks the flash governor (flash.ts) for its strength when it is added: a chain beat
 * inside the gap after another flash burns held (WCAG 2.3.1), and a squall mark's crackle is
 * ambient (always held: it never takes a flash of its own).
 *
 * sync10: a `core` arc (a hero's Bolt from Wren's staff, a chain link) always draws its line:
 * the governor holds only its bloom and light. Held, it burns at `CORE_E`, about the bloom's
 * threshold, as a solid line a few px wide: plainly a bolt, no fresh flash (a thin line in a
 * WCAG flash-sized area lifts its mean luminance by well under the 0.1 that counts).
 */
import { C } from './color';
import type { Batch } from './draw';
import type { Flash } from './flash';
import { Jitter } from './jitter';

const MAX = 32;
const SEGS = 7;
/** Floats per arc: a, b, age, life, delay, flags, rejag timer, gain, then the interior jitter. */
const HEAD = 12;
const STRIDE = HEAD + (SEGS - 1) * 3;
const REJAG = 0.05;
/** Emissive of a live arc: far over the bloom threshold (charge is one of the three lights). */
const HOT = 7;
const FLAG_JUMP = 1;
const FLAG_PULL = 2;
const FLAG_CORE = 4;
/** sync10: a core arc's least emissive and width (world units) while it is hot. */
const CORE_E = 1;
const CORE_W = 0.06;
const CHARGE = C.charge;

export class Arcs {
  private readonly d = new Float32Array(MAX * STRIDE);
  private n = 0;
  private readonly jit = new Jitter(91);
  /** The arcs' combined light this frame: a weighted centre and a strength (0 = none). */
  readonly light = { x: 0, y: 0, z: 0, strength: 0 };
  private readonly gov: Flash | null;

  constructor(gov: Flash | null = null) {
    this.gov = gov;
  }

  get count(): number {
    return this.n;
  }

  /** Start an arc from a to b, after `delay` seconds, lasting `life`. */
  add(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    opts: {
      life?: number;
      delay?: number;
      jump?: boolean;
      pull?: boolean;
      ambient?: boolean;
      /** sync10: the line always draws; the governor holds only its bloom and light. */
      core?: boolean;
    } = {},
  ): void {
    if (this.n >= MAX) this.remove(0);
    const o = this.n * STRIDE;
    const d = this.d;
    d[o] = ax;
    d[o + 1] = ay;
    d[o + 2] = az;
    d[o + 3] = bx;
    d[o + 4] = by;
    d[o + 5] = bz;
    d[o + 6] = 0;
    d[o + 7] = opts.life ?? 0.42;
    d[o + 8] = opts.delay ?? 0;
    d[o + 9] =
      (opts.jump ? FLAG_JUMP : 0) | (opts.pull ? FLAG_PULL : 0) | (opts.core ? FLAG_CORE : 0);
    d[o + 10] = 0;
    d[o + 11] = this.gov ? this.gov.claim(opts.ambient) : 1;
    this.rejag(o);
    this.n++;
  }

  clear(): void {
    this.n = 0;
    this.light.strength = 0;
  }

  private remove(i: number): void {
    const last = this.n - 1;
    if (i !== last) this.d.copyWithin(i * STRIDE, last * STRIDE, last * STRIDE + STRIDE);
    this.n = last;
  }

  private rejag(o: number): void {
    const d = this.d;
    const lx = d[o + 3]! - d[o]!;
    const lz = d[o + 5]! - d[o + 2]!;
    const len = Math.sqrt(lx * lx + lz * lz);
    const j = Math.min(0.2, 0.09 + len * 0.05);
    for (let s = 0; s < SEGS - 1; s++) {
      const p = o + HEAD + s * 3;
      d[p] = this.jit.signed(j);
      d[p + 1] = this.jit.signed(j);
      d[p + 2] = this.jit.signed(j);
    }
  }

  /** Brightness of an arc at age t of life L: a hot strike, a flicker, then out. */
  private static glow(t: number, life: number): number {
    if (t < 0) return 0;
    const k = t / life;
    if (k >= 1) return 0;
    // A smooth fade, no brightness flicker (WCAG 2.3.1, fx2): the crackle is in the shape
    // (`rejag`), which moves the light about without flashing it.
    return t < 0.1 ? 1 : (1 - k) * (1 - k);
  }

  update(dt: number): void {
    const d = this.d;
    let lx = 0;
    let ly = 0;
    let lz = 0;
    let lw = 0;
    let gmax = 0;
    let i = 0;
    while (i < this.n) {
      const o = i * STRIDE;
      const delay = d[o + 8]!;
      if (delay > 0) {
        d[o + 8] = delay - dt;
        i++;
        continue;
      }
      const age = d[o + 6]! + dt;
      if (age >= d[o + 7]!) {
        this.remove(i);
        continue;
      }
      d[o + 6] = age;
      d[o + 10] = d[o + 10]! - dt;
      if (d[o + 10]! <= 0) {
        this.rejag(o);
        d[o + 10] = REJAG;
      }
      const w = Arcs.glow(age, d[o + 7]!) * d[o + 11]!;
      lx += ((d[o]! + d[o + 3]!) / 2) * w;
      ly += ((d[o + 1]! + d[o + 4]!) / 2) * w;
      lz += ((d[o + 2]! + d[o + 5]!) / 2) * w;
      lw += w;
      if (w > 0 && d[o + 11]! > gmax) gmax = d[o + 11]!;
      i++;
    }
    const L = this.light;
    if (lw > 1e-4) {
      L.x = lx / lw;
      L.y = ly / lw;
      L.z = lz / lw;
    }
    // Held arcs never sum back up to a fresh flash's light: the cap follows the strongest
    // live arc's governor gain.
    L.strength = Math.min(1.6 * gmax, lw);
  }

  render(glow: Batch): void {
    const d = this.d;
    const v = glow.v;
    v[6] = CHARGE[0];
    v[7] = CHARGE[1];
    v[8] = CHARGE[2];
    v[9] = 1;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE;
      if (d[o + 8]! > 0) continue;
      const age = d[o + 6]!;
      const life = d[o + 7]!;
      const w = Arcs.glow(age, life);
      if (w <= 0.02) continue;
      const flags = d[o + 9]!;
      const k = age / life;
      // A pull arc's tail runs into its head (the Siphon).
      const pull = flags & FLAG_PULL ? Math.min(1, k * 1.4) ** 2 : 0;
      const ax = d[o]! + (d[o + 3]! - d[o]!) * pull;
      const ay = d[o + 1]! + (d[o + 4]! - d[o + 1]!) * pull;
      const az = d[o + 2]! + (d[o + 5]! - d[o + 2]!) * pull;
      const bx = d[o + 3]!;
      const by = d[o + 4]!;
      const bz = d[o + 5]!;
      // vfx7: the Arc upgrade's gap jump rises high (it reads as a leap, not a kink).
      const bow = flags & FLAG_JUMP ? 0.9 : 0.16;
      let px = ax;
      let py = ay;
      let pz = az;
      // The governor's gain (flash.ts): a held arc is a thin line with no bloom.
      const g = d[o + 11]!;
      const core = (flags & FLAG_CORE) !== 0;
      v[10] = core ? Math.max(HOT * w * g, CORE_E * w) : HOT * w * g;
      // vfx7: ≥ 4 px on a phone while it is hot (was ~1.5 px).
      v[11] = core
        ? Math.max(0.05 + 0.07 * w * g, CORE_W * Math.min(1, w * 2))
        : 0.05 + 0.07 * w * g;
      for (let s = 1; s <= SEGS; s++) {
        const t = s / SEGS;
        let x = ax + (bx - ax) * t;
        let y = ay + (by - ay) * t + Math.sin(t * Math.PI) * bow;
        let z = az + (bz - az) * t;
        if (s < SEGS) {
          const p = o + HEAD + (s - 1) * 3;
          x += d[p]!;
          y += d[p + 1]!;
          z += d[p + 2]!;
        }
        v[0] = px;
        v[1] = py;
        v[2] = pz;
        v[3] = x;
        v[4] = y;
        v[5] = z;
        glow.seg();
        px = x;
        py = y;
        pz = z;
      }
    }
  }
}
