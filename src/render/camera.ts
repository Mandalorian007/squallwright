/**
 * The board camera: a fixed orthographic iso view (30° pitch, 45° yaw) fitted to the board inside
 * the space the HUD leaves (`ctx.ui.layout.freeRect`), landscape or portrait alike (D-012).
 *
 * Zoom and pan (the design's phone rules) ease towards a target: `setZoom(z, focus)`,
 * `panBy(dx, dy)` in CSS px, `resetView()`. Zoom 1 is the whole board with margins; pan is
 * clamped so some of the board always stays in view.
 *
 * The projection is rebuilt only when the canvas size, the free rect or the eased view change;
 * a still frame costs a few comparisons. Screen units are 0..1 over the canvas.
 */
import { mat4 } from '@thunderclap-engine/engine/core';
import { createRay, type Ray, screenRay } from '@thunderclap-engine/engine/input';
import { Camera, type CameraPoint } from '@thunderclap-engine/engine/render';
import { type BoardSpace, MOUNTAIN_H, SEA_Y } from './layout';

const PITCH = (30 * Math.PI) / 180;
const YAW = Math.PI / 4;
const CAM_DIST = 40;
/** Margin round the board at zoom 1, as a fraction of the free rect's size. */
const MARGIN = 0.06;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 2.5;
/** Easing rate (1/s): the view covers ~95% of the way in 0.3 s. */
const EASE = 10;

export interface FreeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class BoardCamera {
  readonly camera: Camera;
  private readonly proj = mat4.create();
  private readonly pt: CameraPoint = { x: 0, y: 0, z: 0 };
  readonly ray: Ray = createRay();
  /** Board centre and half-extent in view space (x right, y up), at zoom 1. */
  private bcx = 0;
  private bcy = 0;
  private bw = 1;
  private bh = 1;
  /** Current and target zoom, and pan (view units, added to the centre). */
  zoom = 1;
  private zoomTo = 1;
  private panX = 0;
  private panY = 0;
  private panXTo = 0;
  private panYTo = 0;
  /** Last fitted inputs: refit only when they change. */
  private cw = 0;
  private ch = 0;
  private fx = 0;
  private fy = 0;
  private fw = 0;
  private fh = 0;
  private fz = -1;
  private fpx = Number.NaN;
  private fpy = Number.NaN;
  /** View units per CSS px at the current zoom (valid after `fit`), and at zoom 1. */
  unitsPerPx = 0.01;
  private u0 = 0;

  constructor(private readonly space: BoardSpace) {
    const cam = Camera.perspective(1, 1, 1, 100);
    cam.depthTest = true;
    cam.depthWrite = true;
    cam.cull = true;
    cam.screen.x = 0;
    cam.screen.y = 0;
    cam.screen.width = 1;
    cam.screen.height = 1;
    const eye = [
      Math.sin(YAW) * Math.cos(PITCH) * CAM_DIST,
      Math.sin(PITCH) * CAM_DIST,
      Math.cos(YAW) * Math.cos(PITCH) * CAM_DIST,
    ];
    cam.lookAt(eye, [0, 0, 0]);
    this.camera = cam;
    this.measureBoard();
  }

  /** The board's view-space box (re-run when the board size changes). */
  measureBoard(): void {
    const v = this.camera.view;
    const hw = this.space.w / 2;
    const hh = this.space.h / 2;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? hw : -hw;
      const z = i & 2 ? hh : -hh;
      // The island's sides go down into the sea; frame from just under land to the hills.
      const y = i & 4 ? MOUNTAIN_H : SEA_Y * 0.45;
      const vx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
      const vy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
      if (vx < x0) x0 = vx;
      if (vx > x1) x1 = vx;
      if (vy < y0) y0 = vy;
      if (vy > y1) y1 = vy;
    }
    this.bcx = (x0 + x1) / 2;
    this.bcy = (y0 + y1) / 2;
    this.bw = x1 - x0;
    this.bh = y1 - y0;
    this.fz = -1;
  }

  /** Ease towards zoom `z` (1..2.5), centred on world point (wx, wz) if given. */
  setZoom(z: number, wx?: number, wz?: number, wy = 0): void {
    this.zoomTo = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    if (wx !== undefined && wz !== undefined) {
      const v = this.camera.view;
      const vx = v[0]! * wx + v[4]! * wy + v[8]! * wz + v[12]!;
      const vy = v[1]! * wx + v[5]! * wy + v[9]! * wz + v[13]!;
      this.panXTo = vx - this.bcx;
      this.panYTo = vy - this.bcy;
    } else if (this.zoomTo === 1) {
      this.panXTo = 0;
      this.panYTo = 0;
    }
    this.clampPan();
  }

  /** Pan by a drag of (dx, dy) CSS px: the board follows the finger. */
  panBy(dx: number, dy: number): void {
    this.panXTo -= dx * this.unitsPerPx;
    this.panYTo += dy * this.unitsPerPx;
    this.clampPan();
  }

  resetView(): void {
    this.zoomTo = 1;
    this.panXTo = 0;
    this.panYTo = 0;
  }

  /** Snap the eased view to its target (sync, tests). */
  settle(): void {
    this.zoom = this.zoomTo;
    this.panX = this.panXTo;
    this.panY = this.panYTo;
  }

  get targetZoom(): number {
    return this.zoomTo;
  }

  /**
   * Keep the board filling the view: pan only as far as the zoomed board overhangs the free
   * rect (plus the margin), so a focus near an edge stops at the edge instead of clipping it.
   * Before the first fit (no free rect yet) the old loose clamp applies.
   */
  private clampPan(): void {
    let lx = this.bw / 2;
    let ly = this.bh / 2;
    if (this.u0 > 0 && this.fw > 0) {
      const u = this.u0 / this.zoomTo;
      const mx = this.fw * u * MARGIN;
      const my = this.fh * u * MARGIN;
      lx = Math.max(0, (this.bw - this.fw * u) / 2 + mx);
      ly = Math.max(0, (this.bh - this.fh * u) / 2 + my);
    }
    this.panXTo = Math.max(-lx, Math.min(lx, this.panXTo));
    this.panYTo = Math.max(-ly, Math.min(ly, this.panYTo));
  }

  /** Pinch or wheel: scale by `factor` keeping CSS px point (px, py) still, at once. */
  zoomAt(px: number, py: number, factor: number): void {
    if (this.u0 <= 0) return;
    const z0 = this.zoom;
    const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z0 * factor));
    const u = this.u0 / z0;
    const u1 = this.u0 / z1;
    const fcx = this.fx + this.fw / 2;
    const fcy = this.fy + this.fh / 2;
    this.zoomTo = z1;
    this.panXTo = this.panX + (px - fcx) * (u - u1);
    this.panYTo = this.panY + (py - fcy) * (u1 - u);
    this.clampPan();
    this.settle();
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-EASE * dt);
    this.zoom += (this.zoomTo - this.zoom) * k;
    this.panX += (this.panXTo - this.panX) * k;
    this.panY += (this.panYTo - this.panY) * k;
    if (Math.abs(this.zoom - this.zoomTo) < 1e-4) this.zoom = this.zoomTo;
    if (Math.abs(this.panX - this.panXTo) < 1e-5) this.panX = this.panXTo;
    if (Math.abs(this.panY - this.panYTo) < 1e-5) this.panY = this.panYTo;
  }

  /**
   * Refit the projection to a canvas of cw×ch CSS px with the free rect `free` (CSS px relative
   * to the canvas). Cheap when nothing changed.
   */
  fit(cw: number, ch: number, free: FreeRect): void {
    if (cw <= 0 || ch <= 0) return;
    let fx = free.x;
    let fy = free.y;
    let fw = free.width;
    let fh = free.height;
    // A free rect too small to hold a board (layout not resolved yet) falls back to the canvas.
    if (fw < 120 || fh < 120) {
      fx = 0;
      fy = 0;
      fw = cw;
      fh = ch;
    }
    if (
      cw === this.cw &&
      ch === this.ch &&
      fx === this.fx &&
      fy === this.fy &&
      fw === this.fw &&
      fh === this.fh &&
      this.zoom === this.fz &&
      this.panX === this.fpx &&
      this.panY === this.fpy
    ) {
      return;
    }
    this.cw = cw;
    this.ch = ch;
    this.fx = fx;
    this.fy = fy;
    this.fw = fw;
    this.fh = fh;
    this.fz = this.zoom;
    this.fpx = this.panX;
    this.fpy = this.panY;
    this.u0 = Math.max(this.bw / (fw * (1 - 2 * MARGIN)), this.bh / (fh * (1 - 2 * MARGIN)));
    this.clampPan();
    const u = this.u0 / this.zoom;
    this.unitsPerPx = u;
    // The centre (board centre plus pan) lands on the free rect's centre.
    const cx = this.bcx + this.panX;
    const cy = this.bcy + this.panY;
    const fcx = fx + fw / 2;
    const fcy = fy + fh / 2;
    const left = cx - fcx * u;
    const top = cy + fcy * u;
    mat4.ortho(this.proj, left, left + cw * u, top - ch * u, top, 1, CAM_DIST * 2);
    this.camera.setProjection(this.proj);
  }

  /** World point → CSS px relative to the canvas. */
  toScreen(wx: number, wy: number, wz: number, out: { px: number; py: number }): void {
    this.camera.worldToScreen(wx, wy, wz, this.pt);
    out.px = this.pt.x * this.cw;
    out.py = this.pt.y * this.ch;
  }

  /** The pick ray through a CSS px point (relative to the canvas); false off the canvas. */
  rayAt(px: number, py: number): boolean {
    if (this.cw <= 0 || this.ch <= 0) return false;
    return screenRay(this.camera, px / this.cw, py / this.ch, this.ray);
  }

  /** The on-screen size of one tile's top (CSS px across its diamond, x and y). */
  tileSizePx(): { w: number; h: number } {
    // A tile's top diamond spans sqrt(2) view units across and sqrt(2)·sin(pitch) down.
    return {
      w: Math.SQRT2 / this.unitsPerPx,
      h: (Math.SQRT2 * Math.sin(PITCH)) / this.unitsPerPx,
    };
  }
}
