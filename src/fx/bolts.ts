/**
 * Sky-to-ground strikes: a small pool of the engine's `Lightning` (one bolt each), so a squall
 * line or the Engine's waking can strike several tiles at once. Each strike also leaves a charge
 * light on the ground that dies with the bolt. The strongest flash lights the whole island
 * through the light mix (ambient and sun lifted, as in the render spike).
 */
import { Lightning } from '@thunderclap-engine/engine/fx/weather';
import type { RenderCore } from '@thunderclap-engine/engine/render';
import { C } from './color';

const POOL = 4;
/** Bolt colour: charge pushed far over the bloom threshold (render spike). */
const HOT = 4.5;

export class Bolts {
  private readonly pool: Lightning[] = [];
  private readonly at = new Float32Array(POOL * 3);
  private readonly age = new Float32Array(POOL).fill(99);
  private next = 0;
  private seed = 1;

  constructor(core: RenderCore) {
    const c = C.charge;
    for (let i = 0; i < POOL; i++) {
      this.pool.push(
        new Lightning(core, {
          color: [c[0] * HOT, c[1] * HOT, c[2] * HOT],
          width: 0.22,
          // The spike's gotcha: the default 140 is far off screen under the ortho camera.
          height: 16,
          growTime: 0.08,
          fadeTime: 0.45,
        }),
      );
    }
  }

  strike(x: number, y: number, z: number): void {
    const i = this.next;
    this.next = (this.next + 1) % POOL;
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    this.pool[i]!.strike(x, y, z, this.seed & 0xffff);
    this.at[i * 3] = x;
    this.at[i * 3 + 1] = y;
    this.at[i * 3 + 2] = z;
    this.age[i] = 0;
  }

  clear(): void {
    for (let i = 0; i < POOL; i++) {
      this.age[i] = 99;
      this.pool[i]!.active = false;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < POOL; i++) {
      this.pool[i]!.update(dt);
      this.age[i] = this.age[i]! + dt;
    }
  }

  /** The strongest sky flash this frame (0..1). */
  get flash(): number {
    let f = 0;
    for (const b of this.pool) if (b.flash > f) f = b.flash;
    return f;
  }

  /** Ground glow of bolt i (0 when spent) and where it is; for the light mix. */
  glow(i: number): number {
    const a = this.age[i]!;
    return a < 0.6 ? (1 - a / 0.6) ** 2 : 0;
  }

  x(i: number): number {
    return this.at[i * 3]!;
  }
  y(i: number): number {
    return this.at[i * 3 + 1]!;
  }
  z(i: number): number {
    return this.at[i * 3 + 2]!;
  }

  get size(): number {
    return POOL;
  }

  destroy(): void {
    for (const b of this.pool) b.destroy();
    this.pool.length = 0;
  }
}
