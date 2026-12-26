/**
 * The title's camera: the board's iso view (orthographic, 30° pitch, 45° yaw), framed for a
 * backdrop rather than for play. The island sits low and wide; in portrait the view closes in on
 * the rise and the wrights, and the storm fills the sky above.
 *
 * Drift: a slow sway of the yaw (±2°), a pan along the coast and a faint breath of zoom, on long
 * incommensurate periods so it never visibly loops. `motion = 0` (reduced motion) holds it still.
 * `update` and `fit` allocate nothing.
 */
import { mat4 } from '@thunderclap-engine/engine/core';
import { Camera } from '@thunderclap-engine/engine/render';

const PITCH = (30 * Math.PI) / 180;
const YAW = Math.PI / 4;
const DIST = 40;

/** Where the island's box goes on screen, for a canvas of aspect `a` (width / height). */
export interface Framing {
  /** The island's view width as a share of the canvas width (over 1 crops its ends). */
  span: number;
  /** Screen x (0..1) of the island box's centre, and how far right of centre to look, as a share of its width. */
  shift: number;
  /** Screen y (0..1) where the island box's centre lands. */
  y: number;
  /** The island's view height may not pass this share of the canvas height. */
  maxH: number;
}

export const smooth = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** The framing for aspect `a`: portrait (≤ 0.65) closes in, landscape (≥ 1.5) shows the coast. */
/** The aspect blend: 0 for portrait (≤ 0.65), 1 for landscape (≥ 1.5). */
export const aspectT = (a: number): number => smooth(0.65, 1.5, a);

export function framingFor(a: number, out: Framing): Framing {
  const t = aspectT(a);
  // flow15 (panel: "art cropped"): portrait no longer crops the island's ends (was 1.7 wide,
  // shifted right, which cut the houses in half); it fits the whole coast, low under the buttons.
  out.span = 1.1 + (1.15 - 1.1) * t;
  out.shift = 0.035 - 0.035 * t;
  out.y = 0.78;
  out.maxH = 0.46 + (0.58 - 0.46) * t;
  return out;
}

export class TitleCamera {
  readonly camera: Camera;
  private readonly proj = mat4.create();
  private readonly eye = new Float32Array(3);
  private readonly target = new Float32Array(3);
  private readonly framing: Framing = { span: 1, shift: 0, y: 0.7, maxH: 0.5 };
  /** Points the framing keeps in view (world x, y, z triplets): the island's corners. */
  private pts: Float32Array = new Float32Array(0);
  private time = 0;
  /** 1 = drift, 0 = hold still (reduced motion). */
  motion = 1;

  constructor() {
    const cam = Camera.perspective(1, 1, 1, 100);
    cam.depthTest = true;
    cam.depthWrite = true;
    cam.cull = true;
    cam.screen.x = 0;
    cam.screen.y = 0;
    cam.screen.width = 1;
    cam.screen.height = 1;
    this.camera = cam;
  }

  /** The points to frame (world x, y, z triplets), and the point the camera looks round. */
  setIsland(points: Float32Array, cx: number, cz: number): void {
    this.pts = points;
    this.cx = cx;
    this.cz = cz;
  }
  private cx = 0;
  private cz = 0;

  update(dt: number): void {
    this.time += dt;
  }

  /** Aim and project for a canvas of cw × ch CSS px. Cheap; call each frame. */
  fit(cw: number, ch: number): void {
    if (cw <= 0 || ch <= 0) return;
    const m = this.motion;
    const t = this.time;
    const yaw = YAW + m * 0.035 * Math.sin((t * Math.PI * 2) / 53);
    const pan = m * 0.45 * Math.sin((t * Math.PI * 2) / 41 + 1.3);
    const breath = 1 + m * 0.022 * Math.sin((t * Math.PI * 2) / 31);

    // Look at the island's centre, slid along the coast (screen right is world +x -z).
    const cx = this.cx + pan * Math.SQRT1_2;
    const cz = this.cz - pan * Math.SQRT1_2;
    const tg = this.target;
    tg[0] = cx;
    tg[1] = 0;
    tg[2] = cz;
    const e = this.eye;
    e[0] = cx + Math.sin(yaw) * Math.cos(PITCH) * DIST;
    e[1] = Math.sin(PITCH) * DIST;
    e[2] = cz + Math.cos(yaw) * Math.cos(PITCH) * DIST;
    this.camera.lookAt(e, tg);

    // The island's points in view space (x right, y up).
    const v = this.camera.view;
    let vx0 = Infinity;
    let vx1 = -Infinity;
    let vy0 = Infinity;
    let vy1 = -Infinity;
    const p = this.pts;
    for (let i = 0; i + 2 < p.length; i += 3) {
      const x = p[i]!;
      const y = p[i + 1]!;
      const z = p[i + 2]!;
      const px = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
      const py = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
      if (px < vx0) vx0 = px;
      if (px > vx1) vx1 = px;
      if (py < vy0) vy0 = py;
      if (py > vy1) vy1 = py;
    }
    const f = framingFor(cw / ch, this.framing);
    const bw = vx1 - vx0;
    const bh = vy1 - vy0;
    // View units per CSS px: the island spans `span` of the width, unless that makes it too tall.
    let u = bw / (f.span * cw);
    if (bh / u > f.maxH * ch) u = bh / (f.maxH * ch);
    u /= breath;
    // The box centre (shifted right in portrait, towards the rise) lands at (0.5, y) on screen.
    const ox = (vx0 + vx1) / 2 + f.shift * bw;
    const oy = (vy0 + vy1) / 2;
    const left = ox - 0.5 * cw * u;
    const top = oy + f.y * ch * u;
    mat4.ortho(this.proj, left, left + cw * u, top - ch * u, top, 1, DIST * 2.5);
    this.camera.setProjection(this.proj);
  }
}
