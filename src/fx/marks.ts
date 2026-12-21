/**
 * Ability marks (vfx7, feel7 §2b): the shapes that make a hero's blow read on a 390-wide phone,
 * where a unit is ~26 px and a mote of 0.03 world is one pixel. A fixed pool of timed marks,
 * drawn into fx's three instance batches (no draws of their own, no allocation per frame):
 *
 * - `star`   contact star: a hot core and rays, one frame full, then out (glow).
 * - `ring`   a flat ring growing (or, a reticle, shrinking) on the ground or over a unit (glow).
 * - `scorch` a dark star burnt into the tile where a bolt landed (soft).
 * - `crack`  jagged dark lines where a shove slammed into rock, a house or a unit (soft).
 * - `strip`  a lane of wind: a pale band and streaks racing along it, or pulled in (soft, lit).
 * - `lance`  a straight bright beam from a hero to a tile (glow): Hesper's frost lance.
 * - `frost`  a ring of ice crystals on the tile (sheen).
 * - `ice`    scattered ice left by a shatter (sheen).
 *
 * `Pulses` are short point lights (a hero's wind-up glow, a bolt's local bloom) for the light mix.
 */
import type { Rgb } from './color';
import { LANCE_HEAD } from './contact';
import type { Batch } from './draw';

export const MK = {
  star: 0,
  ring: 1,
  scorch: 2,
  crack: 3,
  strip: 4,
  lance: 5,
  frost: 6,
  ice: 7,
} as const;
export type MarkKind = (typeof MK)[keyof typeof MK];

/** Strip flags. */
export const PULL = 1;
export const STILL = 2;
/**
 * fx8: a wedge of wind (Gust, Draft): the band widens along the lane and fills in behind its
 * leading edge, low-lit (colour and shape, not a glare: flash8), its streaks skimming the ground
 * under the units' bodies, and it holds ~60% of its life before it fades.
 */
export const WEDGE = 4;

const MAX = 48;
/** fx8: a wedge's band, in pieces. */
const WEDGE_SEGS = 4;
/** kind, x y z, size, size2, dx dz, r g b, age, life, delay, seed, alpha, len, flags, ty */
const STRIDE = 19;
const K = 0;
const X = 1;
const Y = 2;
const Z = 3;
const S = 4;
const S2 = 5;
const DX = 6;
const DZ = 7;
const R = 8;
const AGE = 11;
const LIFE = 12;
const DELAY = 13;
const SEED = 14;
const A = 15;
const LEN = 16;
const FLAGS = 17;
const TY = 18;

/** A cheap hash in [0, 1) for a mark's seed and an index: the same shape every frame. */
function h(seed: number, i: number): number {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export interface MarkOpts {
  size?: number;
  size2?: number;
  dx?: number;
  dz?: number;
  /** A lance's end height. */
  ty?: number;
  alpha?: number;
  len?: number;
  flags?: number;
  delay?: number;
}

export class Marks {
  private readonly d = new Float32Array(MAX * STRIDE);
  private n = 0;
  private seed = 1;

  get count(): number {
    return this.n;
  }

  add(kind: MarkKind, x: number, y: number, z: number, c: Rgb, life: number, o: MarkOpts = {}) {
    if (this.n >= MAX) this.remove(0);
    const d = this.d;
    const b = this.n * STRIDE;
    d[b + K] = kind;
    d[b + X] = x;
    d[b + Y] = y;
    d[b + Z] = z;
    d[b + S] = o.size ?? 0.5;
    d[b + S2] = o.size2 ?? 0;
    d[b + DX] = o.dx ?? 0;
    d[b + DZ] = o.dz ?? 0;
    d[b + R] = c[0];
    d[b + R + 1] = c[1];
    d[b + R + 2] = c[2];
    d[b + AGE] = 0;
    d[b + LIFE] = life;
    d[b + DELAY] = o.delay ?? 0;
    this.seed = (this.seed * 16807) % 2147483647;
    d[b + SEED] = (this.seed % 1000) / 7;
    d[b + A] = o.alpha ?? 1;
    d[b + LEN] = o.len ?? 1;
    d[b + FLAGS] = o.flags ?? 0;
    d[b + TY] = o.ty ?? y;
    this.n++;
  }

  clear(): void {
    this.n = 0;
  }

  private remove(i: number): void {
    const last = this.n - 1;
    if (i !== last) this.d.copyWithin(i * STRIDE, last * STRIDE, last * STRIDE + STRIDE);
    this.n = last;
  }

  update(dt: number): void {
    const d = this.d;
    let i = 0;
    while (i < this.n) {
      const b = i * STRIDE;
      if (d[b + DELAY]! > 0) {
        d[b + DELAY] = d[b + DELAY]! - dt;
        i++;
        continue;
      }
      const age = d[b + AGE]! + dt;
      if (age >= d[b + LIFE]!) {
        this.remove(i);
        continue;
      }
      d[b + AGE] = age;
      i++;
    }
  }

  render(glow: Batch, soft: Batch, sheen: Batch): void {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const b = i * STRIDE;
      if (d[b + DELAY]! > 0) continue;
      const t = d[b + AGE]! / d[b + LIFE]!;
      switch (d[b + K]) {
        case MK.star:
          this.star(b, t, glow);
          break;
        case MK.ring:
          this.ring(b, t, glow);
          break;
        case MK.scorch:
          this.scorch(b, t, soft);
          break;
        case MK.crack:
          this.crack(b, t, soft);
          break;
        case MK.strip:
          this.strip(b, t, soft);
          break;
        case MK.lance:
          this.lance(b, t, glow);
          break;
        case MK.frost:
          this.frost(b, t, sheen);
          break;
        case MK.ice:
          this.ice(b, t, sheen);
          break;
      }
    }
  }

  private colour(v: Float64Array, b: number, a: number, e: number): void {
    const d = this.d;
    v[6] = d[b + R]!;
    v[7] = d[b + R + 1]!;
    v[8] = d[b + R + 2]!;
    v[9] = a;
    v[10] = e;
  }

  /** One frame full, then out over the rest: a hot core and 7 rays. */
  private star(b: number, t: number, glow: Batch): void {
    const d = this.d;
    const v = glow.v;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const s = d[b + S]!;
    const seed = d[b + SEED]!;
    const k = t < 0.2 ? 1 : 1 - (t - 0.2) / 0.8;
    const e = 9 * k * k * d[b + A]!;
    this.colour(v, b, 1, e);
    const core = s * 0.34 * Math.sqrt(k);
    v[0] = x;
    v[1] = y;
    v[2] = z;
    v[3] = core;
    v[4] = core;
    v[5] = core;
    v[11] = seed;
    glow.box();
    const reach = s * (0.55 + 0.45 * easeOut(Math.min(1, t * 4)));
    v[11] = 0.075 * k + 0.01;
    for (let r = 0; r < 7; r++) {
      const ang = (r / 7) * Math.PI * 2 + h(seed, r) * 0.6;
      const el = (h(seed, r + 9) - 0.35) * 1.4;
      const len = reach * (0.55 + 0.45 * h(seed, r + 20)) * (r % 2 ? 0.6 : 1);
      const ce = Math.cos(el);
      v[0] = x;
      v[1] = y;
      v[2] = z;
      v[3] = x + Math.cos(ang) * ce * len;
      v[4] = y + Math.sin(el) * len;
      v[5] = z + Math.sin(ang) * ce * len;
      glow.seg();
    }
  }

  /** A flat ring from radius `size` to `size2`: out (a shock ring) or in (a reticle). */
  private ring(b: number, t: number, glow: Batch): void {
    const d = this.d;
    const v = glow.v;
    const r0 = d[b + S]!;
    const r1 = d[b + S2]!;
    const shrink = r1 < r0;
    const p = shrink ? t * t * (3 - 2 * t) : easeOut(t);
    const r = r0 + (r1 - r0) * p;
    const fade = shrink ? Math.min(1, t * 5) * (t > 0.85 ? (1 - t) / 0.15 : 1) : 1 - t;
    const a = d[b + A]!;
    this.colour(v, b, 1, (shrink ? 2.4 : 5) * fade * a);
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    v[11] = (shrink ? 0.05 : 0.075) * fade + 0.012;
    if (fade <= 0.02) return;
    const N = 20;
    // A reticle turns as it closes; a shock ring is whole.
    const spin = shrink ? t * 1.6 : 0;
    for (let s = 0; s < N; s++) {
      // A reticle is four arcs, not a full circle: it reads as aim, not a blast.
      if (shrink && s % 5 === 4) continue;
      const a0 = (s / N) * Math.PI * 2 + spin;
      const a1 = ((s + 1) / N) * Math.PI * 2 + spin;
      v[0] = x + Math.cos(a0) * r;
      v[1] = y;
      v[2] = z + Math.sin(a0) * r;
      v[3] = x + Math.cos(a1) * r;
      v[4] = y;
      v[5] = z + Math.sin(a1) * r;
      glow.seg();
    }
  }

  /** Fade in fast, hold, fade over the last 40%. */
  private static decal(t: number): number {
    return Math.min(1, t * 20) * (t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
  }

  private scorch(b: number, t: number, soft: Batch): void {
    const d = this.d;
    const v = soft.v;
    const f = Marks.decal(t) * d[b + A]!;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const s = d[b + S]!;
    const seed = d[b + SEED]!;
    // The burn glows a breath before it goes dark.
    const ember = Math.max(0, 1 - t * 6);
    this.colour(v, b, 0.82 * f, 0);
    v[6] = v[6]! + ember * 0.6;
    v[7] = v[7]! + ember * 0.35;
    v[10] = ember * 2.5;
    v[0] = x;
    v[1] = y + 0.006;
    v[2] = z;
    v[3] = s * 0.5;
    v[4] = 0.008;
    v[5] = s * 0.5;
    v[11] = seed;
    soft.box();
    v[9] = 0.7 * f;
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2 + h(seed, r) * 0.7;
      const len = s * (0.45 + 0.55 * h(seed, r + 4));
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      v[0] = x + c * len * 0.5;
      v[1] = y + 0.007;
      v[2] = z - sn * len * 0.5;
      v[3] = len;
      v[4] = 0.008;
      v[5] = s * 0.12;
      v[11] = ang;
      soft.box();
    }
  }

  private crack(b: number, t: number, soft: Batch): void {
    const d = this.d;
    const v = soft.v;
    const f = Marks.decal(t) * d[b + A]!;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const s = d[b + S]!;
    const seed = d[b + SEED]!;
    this.colour(v, b, 0.9 * f, 0);
    v[11] = 0.045;
    for (let r = 0; r < 4; r++) {
      let ang = (r / 4) * Math.PI * 2 + h(seed, r) * 1.2;
      let px = x;
      let pz = z;
      for (let k = 0; k < 3; k++) {
        ang += (h(seed, r * 7 + k) - 0.5) * 1.1;
        const len = s * (0.18 + 0.16 * h(seed, r * 3 + k + 40)) * (1 - k * 0.2);
        const qx = px + Math.cos(ang) * len;
        const qz = pz + Math.sin(ang) * len;
        v[0] = px;
        v[1] = y + 0.012;
        v[2] = pz;
        v[3] = qx;
        v[4] = y + 0.012;
        v[5] = qz;
        soft.seg();
        px = qx;
        pz = qz;
      }
    }
  }

  /**
   * A lane of wind from (x, z) along (dx, dz) for `len` tiles, `size` wide: a pale band and
   * streaks racing down it (or, PULL, drawn back towards the start). STILL: no motion (reduced).
   */
  private strip(b: number, t: number, soft: Batch): void {
    const d = this.d;
    const v = soft.v;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const w = d[b + S]!;
    const dx = d[b + DX]!;
    const dz = d[b + DZ]!;
    const len = d[b + LEN]!;
    const flags = d[b + FLAGS]!;
    const pull = (flags & PULL) !== 0;
    const still = (flags & STILL) !== 0;
    const wedge = (flags & WEDGE) !== 0;
    const seed = d[b + SEED]!;
    const env = still
      ? Math.min(1, t * 10) * (t < 0.8 ? 1 : (1 - t) / 0.2)
      : wedge
        ? Math.min(1, t / 0.08) * (t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4))
        : Math.min(1, t / 0.12) * (t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.55));
    const a = d[b + A]! * env;
    if (a <= 0.01) return;
    const yaw = Math.atan2(-dz, dx);
    if (wedge) {
      this.wedge(b, t, a, x, y, z, w, dx, dz, len, pull, still, seed, yaw, soft);
      return;
    }
    // The band: the lane the wind takes, faintly lit so it reads on the dark storm board.
    // (vfx7 shots: at 0.34 it vanished on the bright grass of the day look — 0.5, and lit.)
    this.colour(v, b, 0.5 * a, 0.9 * a);
    v[0] = x + dx * len * 0.5;
    v[1] = y + 0.03;
    v[2] = z + dz * len * 0.5;
    v[3] = len;
    v[4] = 0.01;
    v[5] = w;
    v[11] = yaw;
    soft.box();
    // A brighter spine down the middle, the wind's leading edge sweeping along it.
    const head = still ? 1 : Math.min(1, t / 0.3);
    const hl = len * head;
    const h0 = pull ? len - hl : 0;
    v[0] = x + dx * (h0 + hl * 0.5);
    v[2] = z + dz * (h0 + hl * 0.5);
    v[1] = y + 0.04;
    v[3] = hl;
    v[5] = w * 0.3;
    v[6] = 0.5 + d[b + R]! * 0.5;
    v[7] = 0.5 + d[b + R + 1]! * 0.5;
    v[8] = 0.5 + d[b + R + 2]! * 0.5;
    v[9] = 0.7 * a;
    v[10] = 1.8 * a;
    soft.box();
    // Streaks: long pale dashes in the air over the lane, racing on.
    const px = -dz;
    const pz = dx;
    v[6] = 0.6 + d[b + R]! * 0.4;
    v[7] = 0.6 + d[b + R + 1]! * 0.4;
    v[8] = 0.6 + d[b + R + 2]! * 0.4;
    for (let s = 0; s < 11; s++) {
      const lat = ((s + 0.5) / 11 - 0.5) * w * 0.95;
      const phase = h(seed, s);
      const speed = 2.2 + h(seed, s + 11) * 1.2;
      let p = still ? phase : (phase + t * speed) % 1;
      if (pull) p = 1 - p;
      const along = p * len;
      const dash = Math.min(0.85, len * 0.3) * (0.7 + 0.6 * h(seed, s + 30));
      const lift = 0.12 + h(seed, s + 50) * 0.45;
      const k = Math.sin(p * Math.PI);
      v[9] = Math.min(1, 1.1 * a * k);
      v[10] = 2.2 * a * k;
      if (v[9]! < 0.02) continue;
      v[0] = x + dx * along + px * lat;
      v[1] = y + lift;
      v[2] = z + dz * along + pz * lat;
      v[3] = dash;
      v[4] = 0.07;
      v[5] = 0.1;
      v[11] = yaw;
      soft.box();
    }
  }

  /**
   * fx8: the Gust's wedge (WEDGE). The band in WEDGE_SEGS pieces, each wider than the last,
   * appearing as the leading edge passes; a tinted spine at that edge; streaks low over the ground.
   * Emissive stays under ~0.9 so it reads as wind, not light.
   */
  private wedge(
    b: number,
    t: number,
    a: number,
    x: number,
    y: number,
    z: number,
    w: number,
    dx: number,
    dz: number,
    len: number,
    pull: boolean,
    still: boolean,
    seed: number,
    yaw: number,
    soft: Batch,
  ): void {
    const d = this.d;
    const v = soft.v;
    const head = still ? 1 : Math.min(1, t / 0.22);
    const seg = len / WEDGE_SEGS;
    for (let i = 0; i < WEDGE_SEGS; i++) {
      const f = (i + 0.5) / WEDGE_SEGS;
      // How far the leading edge has come past this piece (the wind fills in behind it).
      const reach = pull ? head - (1 - f) : head - f;
      const fill = still ? 1 : Math.min(1, Math.max(0, reach * WEDGE_SEGS + 0.5));
      if (fill <= 0.02) continue;
      // Wider and a touch fainter as it fans out along the lane.
      const fan = pull ? 1 - f : f;
      this.colour(v, b, (0.5 - 0.12 * fan) * a * fill, (0.5 - 0.15 * fan) * a * fill);
      v[0] = x + dx * seg * (i + 0.5);
      v[1] = y + 0.03;
      v[2] = z + dz * seg * (i + 0.5);
      v[3] = seg * 1.02;
      v[4] = 0.01;
      v[5] = w * (0.42 + 0.7 * fan);
      v[11] = yaw;
      soft.box();
    }
    // The leading edge: a short tinted bar across the lane, sweeping along it.
    if (!still && head < 1) {
      const along = (pull ? 1 - head : head) * len;
      const fan = pull ? 1 - head : head;
      v[0] = x + dx * along;
      v[1] = y + 0.05;
      v[2] = z + dz * along;
      v[3] = Math.min(0.5, len * 0.2);
      v[4] = 0.015;
      v[5] = w * (0.45 + 0.7 * fan);
      v[6] = 0.35 + d[b + R]! * 0.65;
      v[7] = 0.35 + d[b + R + 1]! * 0.65;
      v[8] = 0.35 + d[b + R + 2]! * 0.65;
      v[9] = 0.75 * a;
      v[10] = 0.9 * a;
      v[11] = yaw;
      soft.box();
    }
    // Streaks: skimming the ground, under the bodies, racing on.
    const px = -dz;
    const pz = dx;
    v[6] = 0.5 + d[b + R]! * 0.5;
    v[7] = 0.5 + d[b + R + 1]! * 0.5;
    v[8] = 0.5 + d[b + R + 2]! * 0.5;
    for (let s = 0; s < 9; s++) {
      const phase = h(seed, s);
      const speed = 2 + h(seed, s + 11) * 1.4;
      let p = still ? phase : (phase + t * speed) % 1;
      if (pull) p = 1 - p;
      const fan = pull ? 1 - p : p;
      const lat = ((s + 0.5) / 9 - 0.5) * w * (0.42 + 0.7 * fan) * 0.9;
      const along = p * len;
      const dash = Math.min(0.75, len * 0.28) * (0.7 + 0.6 * h(seed, s + 30));
      const k = Math.sin(p * Math.PI);
      v[9] = Math.min(1, 0.85 * a * k);
      v[10] = 0.8 * a * k;
      if (v[9]! < 0.02) continue;
      v[0] = x + dx * along + px * lat;
      v[1] = y + 0.05 + h(seed, s + 50) * 0.2;
      v[2] = z + dz * along + pz * lat;
      v[3] = dash;
      v[4] = 0.04;
      v[5] = 0.06;
      v[11] = yaw;
      soft.box();
    }
  }

  /** A straight beam from (x, y, z) to (dx, ty, dz), growing fast, a white core in it. */
  private lance(b: number, t: number, glow: Batch): void {
    const d = this.d;
    const v = glow.v;
    const ax = d[b + X]!;
    const ay = d[b + Y]!;
    const az = d[b + Z]!;
    const bx = d[b + DX]!;
    const by = d[b + TY]!;
    const bz = d[b + DZ]!;
    // The head reaches the target LANCE_HEAD into its life: Rime's contact (fx/contact).
    const g = Math.min(1, t / LANCE_HEAD);
    const k = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
    // The tail leaves after the head lands: it reads as a shot, not a bar.
    const tail = t < 0.5 ? 0 : (t - 0.5) / 0.5;
    const s = d[b + S]!;
    this.colour(v, b, 1, 6 * k * d[b + A]!);
    v[0] = ax + (bx - ax) * tail;
    v[1] = ay + (by - ay) * tail;
    v[2] = az + (bz - az) * tail;
    v[3] = ax + (bx - ax) * g;
    v[4] = ay + (by - ay) * g;
    v[5] = az + (bz - az) * g;
    v[11] = s * (0.4 + 0.6 * k);
    glow.seg();
    v[6] = 1;
    v[7] = 1;
    v[8] = 1;
    v[10] = 9 * k * d[b + A]!;
    v[11] = s * 0.38 * k;
    if (v[11]! > 0.004) glow.seg();
  }

  private frost(b: number, t: number, sheen: Batch): void {
    const d = this.d;
    const v = sheen.v;
    const f = Marks.decal(t) * d[b + A]!;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const r = d[b + S]! * easeOut(Math.min(1, t * 5));
    const seed = d[b + SEED]!;
    this.colour(v, b, 0.85 * f, 0.5 * f);
    for (let s = 0; s < 12; s++) {
      const ang = (s / 12) * Math.PI * 2 + h(seed, s) * 0.3;
      const rr = r * (0.8 + 0.3 * h(seed, s + 5));
      const big = s % 3 === 0;
      v[0] = x + Math.cos(ang) * rr;
      v[1] = y + (big ? 0.06 : 0.02);
      v[2] = z + Math.sin(ang) * rr;
      v[3] = big ? 0.22 : 0.14;
      v[4] = big ? 0.12 : 0.03;
      v[5] = 0.05;
      v[11] = -ang + Math.PI / 2 + (h(seed, s + 7) - 0.5) * 0.8;
      sheen.box();
    }
  }

  private ice(b: number, t: number, sheen: Batch): void {
    const d = this.d;
    const v = sheen.v;
    const f = Marks.decal(t) * d[b + A]!;
    const x = d[b + X]!;
    const y = d[b + Y]!;
    const z = d[b + Z]!;
    const r = d[b + S]!;
    const seed = d[b + SEED]!;
    this.colour(v, b, 0.9 * f, 0.35 * f);
    for (let s = 0; s < 14; s++) {
      const ang = h(seed, s) * Math.PI * 2;
      const rr = r * Math.sqrt(h(seed, s + 3));
      const sz = 0.05 + 0.09 * h(seed, s + 8);
      v[0] = x + Math.cos(ang) * rr;
      v[1] = y + sz * 0.3;
      v[2] = z + Math.sin(ang) * rr;
      v[3] = sz;
      v[4] = sz * 0.6;
      v[5] = sz * 0.7;
      v[11] = ang * 3;
      sheen.box();
    }
  }
}

/** Short point lights: a hero's wind-up glow (ramping in), a bolt's local bloom (out). */
export class Pulses {
  private readonly d = new Float32Array(8 * 10);
  private n = 0;

  /** A light at (x, y, z), colour c × strength, `ramp` seconds in, then out over `life`. */
  add(
    x: number,
    y: number,
    z: number,
    c: Rgb,
    strength: number,
    radius: number,
    ramp: number,
    life: number,
  ) {
    if (this.n >= 8) return;
    const o = this.n++ * 10;
    const d = this.d;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = c[0] * strength;
    d[o + 4] = c[1] * strength;
    d[o + 5] = c[2] * strength;
    d[o + 6] = radius;
    d[o + 7] = ramp;
    d[o + 8] = life;
    d[o + 9] = 0;
  }

  clear(): void {
    this.n = 0;
  }

  update(dt: number): void {
    const d = this.d;
    let i = 0;
    while (i < this.n) {
      const o = i * 10;
      d[o + 9] = d[o + 9]! + dt;
      if (d[o + 9]! >= d[o + 7]! + d[o + 8]!) {
        const last = (this.n - 1) * 10;
        if (o !== last) d.copyWithin(o, last, last + 10);
        this.n--;
        continue;
      }
      i++;
    }
  }

  /** Feed each live light to `add` (the light mix). */
  each(
    add: (x: number, y: number, z: number, r: number, g: number, b: number, rad: number) => unknown,
  ): void {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const o = i * 10;
      const age = d[o + 9]!;
      const ramp = d[o + 7]!;
      const k = age < ramp ? age / ramp : 1 - (age - ramp) / d[o + 8]!;
      const kk = k * k;
      add(d[o]!, d[o + 1]!, d[o + 2]!, d[o + 3]! * kk, d[o + 4]! * kk, d[o + 5]! * kk, d[o + 6]!);
    }
  }
}
