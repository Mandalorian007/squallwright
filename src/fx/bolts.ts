/**
 * Sky-to-ground strikes: a small pool of the engine's `Lightning` (one bolt each), so a squall
 * line or the Engine's waking can strike several tiles at once. Each strike also leaves a charge
 * light on the ground that dies with the bolt. The sky flash goes through the shared governor
 * (flash.ts): the engine's own `Lightning.flash` flickers (`cos 40a`) and is never read.
 */
import { Lightning } from '@thunderclap-engine/engine/fx/weather';
import type { RenderCore } from '@thunderclap-engine/engine/render';
import { C } from './color';
import { Flash } from './flash';

const POOL = 4;
/** Bolt colour: charge pushed far over the bloom threshold (render spike). */
const HOT = 4.5;
const CHARGE = C.charge;
/**
 * A bolt struck inside the flash gap (the sky flash is held, not restarted) burns at this much of
 * full: still plainly a bolt, but it adds no fresh flash to its corner of the screen (WCAG 2.3.1).
 */
const HELD = 0.15;

export class Bolts {
  private readonly pool: Lightning[] = [];
  private readonly at = new Float32Array(POOL * 3);
  private readonly age = new Float32Array(POOL).fill(99);
  private readonly gain = new Float32Array(POOL).fill(1);
  private next = 0;
  private seed = 1;
  private readonly sky: Flash;

  constructor(core: RenderCore, sky: Flash = new Flash()) {
    this.sky = sky;
    const c = C.charge;
    for (let i = 0; i < POOL; i++) {
      this.pool.push(
        new Lightning(core, {
          color: [c[0] * HOT, c[1] * HOT, c[2] * HOT],
          width: 0.16,
          // The spike's gotcha: the default 140 is far off screen under the ortho camera.
          height: 16,
          growTime: 0.08,
          fadeTime: 0.3,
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
    this.gain[i] = this.sky.trigger(1) ? 1 : HELD;
  }

  clear(): void {
    for (let i = 0; i < POOL; i++) {
      this.age[i] = 99;
      this.pool[i]!.active = false;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < POOL; i++) {
      const b = this.pool[i]!;
      b.update(dt);
      this.age[i] = this.age[i]! + dt;
      if (!b.active) continue;
      // The engine flickers each bolt as it fades (brightness × (0.7 + 0.3·cos 40t), not
      // configurable: upstream ask in docs/workstreams/fx2.md). Divide it back out through the
      // public colour, so the bolt fades smoothly and adds no flashes of its own (WCAG 2.3.1).
      const k = (HOT * this.gain[i]!) / (0.7 + 0.3 * Math.cos(b.age * 40));
      const c = b.color;
      c[0] = CHARGE[0] * k;
      c[1] = CHARGE[1] * k;
      c[2] = CHARGE[2] * k;
    }
  }

  /**
   * Ground glow of bolt i (0 when spent); for the light mix. It follows the governed sky flash,
   * so a strike inside the flash gap lights the ground no brighter than the flash already is
   * (no local re-flash).
   */
  glow(i: number): number {
    return this.age[i]! < 0.6 ? this.sky.value : 0;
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
