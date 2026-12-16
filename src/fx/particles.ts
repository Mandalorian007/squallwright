/**
 * A CPU particle pool: sparks, droplets, dust, shards and streaks. Fixed capacity, struct of
 * arrays, swap-remove on death, so `update` and `render` never allocate. Callers fill `spec`
 * and call `emit()`; nothing about a particle needs an object.
 */
import type { Rgb } from './color';
import type { Batch } from './draw';

const STRIDE = 20;
const X = 0;
const Y = 1;
const Z = 2;
const VX = 3;
const VY = 4;
const VZ = 5;
const AGE = 6;
const LIFE = 7;
const S0 = 8;
const S1 = 9;
const GRAV = 10;
const DRAG = 11;
const R = 12;
const G = 13;
const B = 14;
const A = 15;
const E = 16;
const STRETCH = 17;
const FLAT = 18;
const FLOOR = 19;

/** What the next `emit()` makes. Reset between uses; every field has a plain default. */
export class ParticleSpec {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Seconds. */
  life = 0.5;
  /** Edge length at birth and at death. */
  size = 0.05;
  size1 = 0;
  /** Downward acceleration (units/s²). */
  grav = 0;
  /** Velocity lost per second, as a fraction. */
  drag = 0;
  r = 1;
  g = 1;
  b = 1;
  /** Soft particles: alpha at full strength. */
  a = 1;
  /** Glow particles: emissive at birth (fades to 0). */
  e = 0;
  /** Lengthen along the velocity: extra length per unit of speed (0 = a cube). */
  stretch = 0;
  /** Height as a fraction of the size (1 = a cube; small = a flat chip or film). */
  flat = 1;
  /** Dies on reaching this height (a droplet landing). -Infinity = never. */
  floor = Number.NEGATIVE_INFINITY;
  /** Glow (opaque, emissive) or soft (alpha-blended). */
  glow = false;

  reset(): this {
    this.x = this.y = this.z = 0;
    this.vx = this.vy = this.vz = 0;
    this.life = 0.5;
    this.size = 0.05;
    this.size1 = 0;
    this.grav = 0;
    this.drag = 0;
    this.r = this.g = this.b = 1;
    this.a = 1;
    this.e = 0;
    this.stretch = 0;
    this.flat = 1;
    this.floor = Number.NEGATIVE_INFINITY;
    this.glow = false;
    return this;
  }

  at(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  vel(vx: number, vy: number, vz: number): this {
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    return this;
  }

  color(c: Rgb, a = 1): this {
    this.r = c[0];
    this.g = c[1];
    this.b = c[2];
    this.a = a;
    return this;
  }
}

export class Particles {
  readonly capacity: number;
  readonly spec = new ParticleSpec();
  private readonly d: Float32Array;
  private readonly glowFlag: Uint8Array;
  private n = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.d = new Float32Array(capacity * STRIDE);
    this.glowFlag = new Uint8Array(capacity);
  }

  get count(): number {
    return this.n;
  }

  /** Make one particle from `spec`. False when the pool is full (the particle is dropped). */
  emit(): boolean {
    if (this.n >= this.capacity) return false;
    const s = this.spec;
    const o = this.n * STRIDE;
    const d = this.d;
    d[X + o] = s.x;
    d[Y + o] = s.y;
    d[Z + o] = s.z;
    d[VX + o] = s.vx;
    d[VY + o] = s.vy;
    d[VZ + o] = s.vz;
    d[AGE + o] = 0;
    d[LIFE + o] = Math.max(1e-3, s.life);
    d[S0 + o] = s.size;
    d[S1 + o] = s.size1;
    d[GRAV + o] = s.grav;
    d[DRAG + o] = s.drag;
    d[R + o] = s.r;
    d[G + o] = s.g;
    d[B + o] = s.b;
    d[A + o] = s.a;
    d[E + o] = s.e;
    d[STRETCH + o] = s.stretch;
    d[FLAT + o] = s.flat;
    d[FLOOR + o] = s.floor;
    this.glowFlag[this.n] = s.glow ? 1 : 0;
    this.n++;
    return true;
  }

  clear(): void {
    this.n = 0;
  }

  update(dt: number): void {
    const d = this.d;
    let i = 0;
    while (i < this.n) {
      const o = i * STRIDE;
      const age = d[AGE + o]! + dt;
      if (age >= d[LIFE + o]! || d[Y + o]! < d[FLOOR + o]!) {
        this.kill(i);
        continue;
      }
      d[AGE + o] = age;
      const k = Math.max(0, 1 - d[DRAG + o]! * dt);
      d[VX + o] = d[VX + o]! * k;
      d[VY + o] = (d[VY + o]! - d[GRAV + o]! * dt) * k;
      d[VZ + o] = d[VZ + o]! * k;
      d[X + o] = d[X + o]! + d[VX + o]! * dt;
      d[Y + o] = d[Y + o]! + d[VY + o]! * dt;
      d[Z + o] = d[Z + o]! + d[VZ + o]! * dt;
      i++;
    }
  }

  private kill(i: number): void {
    const last = this.n - 1;
    if (i !== last) {
      this.d.copyWithin(i * STRIDE, last * STRIDE, last * STRIDE + STRIDE);
      this.glowFlag[i] = this.glowFlag[last]!;
    }
    this.n = last;
  }

  /** Append every live particle to its batch (the caller begins and draws the batches). */
  render(glow: Batch, soft: Batch): void {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE;
      const k = d[AGE + o]! / d[LIFE + o]!;
      const size = d[S0 + o]! + (d[S1 + o]! - d[S0 + o]!) * k;
      if (size <= 0.001) continue;
      const x = d[X + o]!;
      const y = d[Y + o]!;
      const z = d[Z + o]!;
      const isGlow = this.glowFlag[i] === 1;
      const batch = isGlow ? glow : soft;
      // Soft: a quick fade in, then out. Glow: emissive dies away with the particle.
      const fade = Math.min(1, k * 8) * (1 - k);
      const alpha = isGlow ? 1 : d[A + o]! * fade;
      const e = isGlow ? d[E + o]! * (1 - k * k) : d[E + o]! * fade;
      const st = d[STRETCH + o]!;
      if (st > 0) {
        const vx = d[VX + o]!;
        const vy = d[VY + o]!;
        const vz = d[VZ + o]!;
        const sp = Math.hypot(vx, vy, vz);
        if (sp > 1e-4) {
          const half = (st * sp) / 2;
          const ux = (vx / sp) * half;
          const uy = (vy / sp) * half;
          const uz = (vz / sp) * half;
          batch.seg(
            x - ux,
            y - uy,
            z - uz,
            x + ux,
            y + uy,
            z + uz,
            size,
            d[R + o]!,
            d[G + o]!,
            d[B + o]!,
            alpha,
            e,
          );
          continue;
        }
      }
      batch.box(
        x,
        y,
        z,
        size,
        size * d[FLAT + o]!,
        size,
        d[R + o]!,
        d[G + o]!,
        d[B + o]!,
        alpha,
        e,
      );
    }
  }
}
