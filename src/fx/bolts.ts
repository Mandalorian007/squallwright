/**
 * Sky-to-ground strikes: a small pool of the engine's `Lightning` (one bolt each), so a squall
 * line or the Engine's waking can strike several tiles at once. Each strike also leaves a charge
 * light on the ground that dies with the bolt. The sky flash goes through the shared governor
 * (flash.ts): the engine's own `Lightning.flash` flickers (`cos 40a`) and is never read.
 */
import { Lightning } from '@thunderclap-engine/engine/fx/weather';
import type { RenderCore } from '@thunderclap-engine/engine/render';
import { C } from './color';
import { BOLT_GROW } from './contact';
import { FLASH_HELD, Flash } from './flash';

const POOL = 4;
/** Bolt colour: charge pushed far over the bloom threshold (render spike). */
const HOT = 4.5;
const CHARGE = C.charge;
/**
 * vfx7 (feel7 B1): the stroke is 0.30 wide (was 0.16) with a halo twice as wide at 35%, one
 * strand only — the engine's branches walk down past the strike point, and on the phone the bolt
 * read as running ~110 px on past its target to the board's edge (a miss). It ends on the target.
 */
const WIDTH = 0.3;
const HALO = 0.35;
/** A bolt with no sky wash still lights its own ground: 40 ms full, out by 160 ms. */
const LOCAL_HOLD = 0.04;
const LOCAL_FADE = 0.12;

export class Bolts {
  private readonly pool: Lightning[] = [];
  private readonly halo: Lightning[] = [];
  /** 1: the strike washed the sky (governed); 0: a local bloom only. */
  private readonly washed = new Uint8Array(POOL);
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
          width: WIDTH,
          // The spike's gotcha: the default 140 is far off screen under the ortho camera.
          height: 16,
          growTime: BOLT_GROW,
          fadeTime: 0.3,
          strands: 1,
        }),
      );
      this.halo.push(
        new Lightning(core, {
          color: [c[0] * HOT * HALO, c[1] * HOT * HALO, c[2] * HOT * HALO],
          width: WIDTH * 2,
          height: 16,
          growTime: BOLT_GROW,
          fadeTime: 0.22,
          strands: 1,
        }),
      );
    }
  }

  /**
   * A bolt down onto (x, y, z). `wash`: the whole sky flashes (weather, the Engine, a big kill);
   * false lights only the ground where it lands (a hero's ordinary Bolt, vfx7). Either way the
   * flash governor decides: returns the strike's strength, 1 for a fresh flash (or one joining
   * the blow just begun), less inside the gap. Its contact debris should burn at the same.
   */
  strike(x: number, y: number, z: number, wash = true): number {
    const i = this.next;
    this.next = (this.next + 1) % POOL;
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    this.pool[i]!.strike(x, y, z, this.seed & 0xffff);
    this.halo[i]!.strike(x, y, z, this.seed & 0xffff);
    this.washed[i] = wash ? 1 : 0;
    this.at[i * 3] = x;
    this.at[i * 3 + 1] = y;
    this.at[i * 3 + 2] = z;
    this.age[i] = 0;
    // Inside the flash gap a bolt burns held (FLASH_HELD): still plainly a bolt, but it adds no
    // fresh flash to its corner of the screen (WCAG 2.3.1).
    const g = wash ? (this.sky.trigger(1) ? 1 : FLASH_HELD) : this.sky.claim();
    this.gain[i] = g;
    return g;
  }

  clear(): void {
    for (let i = 0; i < POOL; i++) {
      this.age[i] = 99;
      this.pool[i]!.active = false;
      this.halo[i]!.active = false;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < POOL; i++) {
      const b = this.pool[i]!;
      b.update(dt);
      const hb = this.halo[i]!;
      hb.update(dt);
      if (hb.active) {
        const kh = (HOT * HALO * this.gain[i]!) / (0.7 + 0.3 * Math.cos(hb.age * 40));
        hb.color[0] = CHARGE[0] * kh;
        hb.color[1] = CHARGE[1] * kh;
        hb.color[2] = CHARGE[2] * kh;
      }
      this.age[i] = this.age[i]! + dt;
      if (!b.active) continue;
      // The engine flickers each bolt as it fades (brightness × (0.7 + 0.3·cos 40t), not
      // configurable: upstream ask in docs/archive/workstreams/fx2.md). Divide it back out through the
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
    const a = this.age[i]!;
    if (this.washed[i]) return a < 0.6 ? this.sky.value : 0;
    // A local bloom held by the governor lights its ground no more than a held column.
    const g = 1.4 * this.gain[i]!;
    if (a < LOCAL_HOLD) return g;
    return a < LOCAL_HOLD + LOCAL_FADE ? g * (1 - (a - LOCAL_HOLD) / LOCAL_FADE) : 0;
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
    for (const b of this.halo) b.destroy();
    this.pool.length = 0;
    this.halo.length = 0;
  }
}
