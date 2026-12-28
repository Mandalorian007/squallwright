/**
 * fx's light pass. The board sets `frame.lights` (its sun, ambient, fog and the lamps); fx runs
 * right after it (C11) and swaps in its own `Lights`: a copy of the board's, brightened by any
 * flash, with the lamps near a hit house flickering, plus fx's own charge lights appended. The
 * board's object is never written to, so its next frame starts clean. No allocation per frame:
 * every point light and colour array here is made once.
 */
import { Lights, MAX_POINT_LIGHTS, type PointLight } from '@thunderclap-engine/engine/render';

interface OwnPoint extends PointLight {
  position: Float32Array;
  color: Float32Array;
}

function own(): OwnPoint {
  return { position: new Float32Array(3), color: new Float32Array(3), radius: 1 };
}

export class LightMix {
  readonly lights = new Lights();
  private readonly pool: OwnPoint[] = [];
  private readonly sunColor = new Float32Array(3);
  private readonly fogColor = new Float32Array(3);
  private readonly flickers = new Float32Array(16 * 4); // x, z, age, life
  private flickerCount = 0;
  private time = 0;
  /** Sky flash this frame (0..1+): ambient ×(1 + 2.2f), sun ×(1 + 1.4f) (softer than the spike: a phone screen washes out). */
  flash = 0;
  /** A soft darkening of the island (0..1), for a storm's heavy moments. Unused at 0. */
  gloom = 0;
  /** feel27: a warm lift of the sun and the ambient (0..1): the storm breaks over a won shore. */
  warm = 0;

  constructor() {
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) this.pool.push(own());
  }

  /** Make the lamps within `radius` of (x, z) stutter for `life` seconds (a house hit). */
  flicker(x: number, z: number, life: number): void {
    if (this.flickerCount >= 16) return;
    const o = this.flickerCount * 4;
    this.flickers[o] = x;
    this.flickers[o + 1] = z;
    this.flickers[o + 2] = 0;
    this.flickers[o + 3] = life;
    this.flickerCount++;
  }

  clear(): void {
    this.flickerCount = 0;
    this.flash = 0;
  }

  update(dt: number): void {
    this.time += dt;
    let i = 0;
    while (i < this.flickerCount) {
      const o = i * 4;
      const age = this.flickers[o + 2]! + dt;
      if (age >= this.flickers[o + 3]!) {
        const last = (this.flickerCount - 1) * 4;
        this.flickers.copyWithin(o, last, last + 4);
        this.flickerCount--;
        continue;
      }
      this.flickers[o + 2] = age;
      i++;
    }
  }

  /** How much a lamp at (x, z) is dimmed by the current flickers (1 = steady). */
  private lampGain(x: number, z: number): number {
    let g = 1;
    for (let i = 0; i < this.flickerCount; i++) {
      const o = i * 4;
      const dx = x - this.flickers[o]!;
      const dz = z - this.flickers[o + 1]!;
      if (dx * dx + dz * dz > 1.6 * 1.6) continue;
      const k = this.flickers[o + 2]! / this.flickers[o + 3]!;
      // A stutter: hard drops early, settling back to steady.
      const s = Math.sin(this.time * 47 + o) * Math.sin(this.time * 23);
      const drop = s > 0.1 ? 0.85 : 0.25;
      g = Math.min(g, 1 - drop * (1 - k));
    }
    return g;
  }

  /**
   * Copy the board's lights into ours, apply flash and flicker, and leave room for `extra`
   * fx lights (returned by `add`). Call once per frame before `add`.
   */
  begin(src: Lights): void {
    const L = this.lights;
    const f = this.flash;
    const g = 1 - 0.35 * this.gloom;
    const w = this.warm;
    const a = src.ambient;
    L.ambient[0] = a[0]! * (1 + 2.2 * f) * g * (1 + 0.3 * w);
    L.ambient[1] = a[1]! * (1 + 2.2 * f) * g * (1 + 0.26 * w);
    L.ambient[2] = a[2]! * (1 + 2.2 * f) * g * (1 + 0.12 * w);
    if (a.length > 3) L.ambient[3] = a[3]!;
    const s = src.sun;
    L.sun.direction = s.direction;
    const sc = s.color;
    this.sunColor[0] = sc[0]! * (1 + 1.4 * f) * g * (1 + 0.9 * w);
    this.sunColor[1] = sc[1]! * (1 + 1.4 * f) * g * (1 + 0.74 * w);
    this.sunColor[2] = sc[2]! * (1 + 1.4 * f) * g * (1 + 0.42 * w);
    L.sun.color = this.sunColor;
    L.sun.shadow = s.shadow;
    L.sun.layers = s.layers;
    const fc = src.fog.color;
    this.fogColor[0] = fc[0]!;
    this.fogColor[1] = fc[1]!;
    this.fogColor[2] = fc[2]!;
    L.fog.color = this.fogColor;
    L.fog.density = src.fog.density;
    L.fog.near = src.fog.near;
    L.fog.far = src.fog.far;
    L.spots.length = 0;
    for (let i = 0; i < src.spots.length; i++) L.spots.push(src.spots[i]!);
    L.points.length = 0;
    const n = Math.min(src.points.length, MAX_POINT_LIGHTS);
    for (let i = 0; i < n; i++) {
      const p = src.points[i]!;
      const q = this.pool[i]!;
      const gain = this.flickerCount > 0 ? this.lampGain(p.position[0]!, p.position[2]!) : 1;
      q.position[0] = p.position[0]!;
      q.position[1] = p.position[1]!;
      q.position[2] = p.position[2]!;
      q.color[0] = p.color[0]! * gain;
      q.color[1] = p.color[1]! * gain;
      q.color[2] = p.color[2]! * gain;
      q.radius = p.radius;
      q.layers = p.layers;
      L.points.push(q);
    }
  }

  /** Append one fx point light; false when the 16 are taken (the board's lamps come first). */
  add(x: number, y: number, z: number, r: number, g: number, b: number, radius: number): boolean {
    const L = this.lights;
    if (L.points.length >= MAX_POINT_LIGHTS) return false;
    const q = this.pool[L.points.length]!;
    q.position[0] = x;
    q.position[1] = y;
    q.position[2] = z;
    q.color[0] = r;
    q.color[1] = g;
    q.color[2] = b;
    q.radius = radius;
    q.layers = undefined;
    L.points.push(q);
    return true;
  }
}
