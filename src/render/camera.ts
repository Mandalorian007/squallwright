/**
 * The board camera: an orthographic iso view (45° yaw) fitted to the board inside the space the
 * HUD leaves (`ctx.ui.layout.freeRect`), landscape or portrait alike (D-012).
 *
 * The frame is the land, not the scenery (readout log): at zoom 1 the 8×8 diamond runs to
 * within a few px of the free rect's sides. Above the land the frame keeps headroom for the
 * tallest unit on the far corner tile and its health plate; below it, a sliver of the island's
 * side. The sea and the rest of the island's sides run off under the HUD.
 *
 * Pitch is 30° when the height is what binds. When the width binds and height is left over, the
 * pitch rises to use it, up to 45°: the same tile width, a taller tile and an easier tap
 * (board2 did this for portrait; it now holds for any free rect).
 *
 * A banner band along the top of the free rect (the HUD's floating step banners, portrait) is
 * kept clear of the board's land: only the headroom above the land may sit under it.
 *
 * Zoom and pan (the design's phone rules) ease towards a target: `setZoom(z, focus)`,
 * `panBy(dx, dy)` in CSS px, `resetView()`. Zoom 1 is the whole land; pan is clamped so some of
 * the board always stays in view.
 *
 * The projection is rebuilt only when the canvas size, the free rect or the eased view change;
 * a still frame costs a few comparisons. Screen units are 0..1 over the canvas.
 */

import { mat4 } from '@thunderclap-engine/engine/core';
import { createRay, type Ray, screenRay } from '@thunderclap-engine/engine/input';
import { Camera, type CameraPoint } from '@thunderclap-engine/engine/render';
import { EDGE_X, EDGE_Y, HEAD, PITCH, PITCH_MAX, SKIRT } from './frame';
import type { BoardSpace } from './layout';

const YAW = Math.PI / 4;
const CAM_DIST = 40;
/** Clear CSS px kept round the lit tiles when the camera frames them (`aimFrame`). */
const AIM_PAD = 10;
/** A select focus this close to the whole board is not worth the camera moving. */
const FOCUS_MIN = 1.12;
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
  /** The aim box (view units): what `aimFrame` keeps on screen. */
  private ax0 = Infinity;
  private ax1 = -Infinity;
  private ay0 = Infinity;
  private ay1 = -Infinity;
  /** View units per CSS px at the current zoom (valid after `fit`), and at zoom 1. */
  unitsPerPx = 0.01;
  private u0 = 0;
  /** Current pitch (radians) and its board box's land top (view y; the box top less hills). */
  private pitch = PITCH;
  private landTop = 0;
  private boxTop = 0;
  /** Screen-y shift (CSS px at zoom 1) of the board centre below the free rect's centre. */
  private offY = 0;
  /** CSS px at the free rect's top that the board's land keeps clear of (the banner band). */
  topBand = 0;
  private fb = -1;
  /** Reduced motion: jump to each zoom and pan goal instead of easing. */
  snap = false;

  constructor(private readonly space: BoardSpace) {
    const cam = Camera.perspective(1, 1, 1, 100);
    cam.depthTest = true;
    cam.depthWrite = true;
    cam.cull = true;
    cam.screen.x = 0;
    cam.screen.y = 0;
    cam.screen.width = 1;
    cam.screen.height = 1;
    this.camera = cam;
    this.aim(PITCH);
  }

  /** Point the camera down at `pitch` and re-measure the board's box. */
  private aim(pitch: number): void {
    this.pitch = pitch;
    const eye = [
      Math.sin(YAW) * Math.cos(pitch) * CAM_DIST,
      Math.sin(pitch) * CAM_DIST,
      Math.cos(YAW) * Math.cos(pitch) * CAM_DIST,
    ];
    this.camera.lookAt(eye, [0, 0, 0]);
    this.measureBoard();
  }

  /**
   * The frame's view-space box (re-run when the board size changes): the land's diamond across;
   * from a sliver of the island's side under the near corner up to the headroom over the far
   * corner tile.
   */
  measureBoard(): void {
    const v = this.camera.view;
    const hw = this.space.w / 2;
    const hh = this.space.h / 2;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let land = -Infinity;
    for (let i = 0; i < 4; i++) {
      const x = i & 1 ? hw : -hw;
      const z = i & 2 ? hh : -hh;
      const vx = v[0]! * x + v[8]! * z + v[12]!;
      const vy = v[1]! * x + v[9]! * z + v[13]!;
      if (vx < x0) x0 = vx;
      if (vx > x1) x1 = vx;
      if (vy < y0) y0 = vy;
      // The land's own top corner: what the banner band must not cover.
      if (vy > land) land = vy;
    }
    // The camera sits off the +x +z corner, so tile (0, 0) is the far one: a unit's head there
    // is the highest thing the frame must hold.
    const head = v[1]! * (0.5 - hw) + v[5]! * HEAD + v[9]! * (0.5 - hh) + v[13]!;
    const y1 = Math.max(land, head);
    y0 -= v[5]! * SKIRT;
    this.landTop = land;
    this.boxTop = y1;
    this.bcx = (x0 + x1) / 2;
    this.bcy = (y0 + y1) / 2;
    this.bw = x1 - x0;
    this.bh = y1 - y0;
    this.fz = -1;
  }

  /**
   * CSS px of height the frame needs at `pitch` when the land spans the free rect's width
   * (`u` view units per px): the land and the skirt, under the headroom or the banner band,
   * whichever reaches lower. From the board's size alone, so the fit can search before aiming.
   */
  private heightAt(pitch: number, u: number): number {
    const s = Math.sin(pitch);
    const c = Math.cos(pitch);
    const land = ((this.space.w + this.space.h) / Math.SQRT2) * s;
    const head = Math.max(0, HEAD * c - (Math.SQRT2 / 2) * s);
    return Math.max(EDGE_Y + head / u, this.topBand) + (land + SKIRT * c) / u + EDGE_Y;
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

  /** The current pitch, radians (30° landscape, up to 45° in a tall free rect). */
  get currentPitch(): number {
    return this.pitch;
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
      const mx = EDGE_X * u;
      const my = EDGE_Y * u;
      // A zoomed board that fits the rect's width keeps both corners inside it (under a side
      // rail is out of sight); wider than the rect, it pans as far as it overhangs plus margin.
      const over = (this.bw - this.fw * u) / 2;
      lx = over <= 0 ? Math.min(-over, mx) : over + mx;
      ly = Math.max(0, (this.bh - this.fh * u) / 2 + my);
    }
    this.panXTo = Math.max(-lx, Math.min(lx, this.panXTo));
    this.panYTo = Math.max(-ly, Math.min(ly, this.panYTo));
  }

  /**
   * The largest zoom (>= 1) at which the board's box stays inside the free rect on both
   * axes. The select focus stops there (critic P1-5); a pinch may go further on purpose. Where the land
   * already fills that space the cap is 1: a zoom of a few percent only moves tiles under the
   * finger.
   */
  focusCap(): number {
    if (this.u0 <= 0 || this.fw <= 0) return MAX_ZOOM;
    // Both axes always bind: a side of the free rect that is the screen's own edge (portrait)
    // crops the board just as a rail would cover it. The whole board staying visible wins.
    const land = this.bh - (this.boxTop - this.landTop);
    const z = Math.min(
      MAX_ZOOM,
      (this.fw * this.u0) / this.bw,
      (Math.max(1, this.fh - this.topBand) * this.u0) / Math.max(1e-6, land),
    );
    return z < FOCUS_MIN ? MIN_ZOOM : z;
  }

  /**
   * The aim zoom (board5): frame a set of tiles, say a wright and the tiles her armed ability
   * can reach. `aimBegin`, then `aimAdd` for each tile, then `aimFrame`. The camera eases to
   * the largest zoom (up to `maxZoom`) that keeps every added tile, and a unit standing on it,
   * inside the free rect; where that is hardly a zoom at all it shows the whole board instead.
   * So a tile that was added is never off screen.
   */
  aimBegin(): void {
    this.ax0 = Infinity;
    this.ax1 = -Infinity;
    this.ay0 = Infinity;
    this.ay1 = -Infinity;
  }

  /** Add the tile whose centre is world (wx, wz) to the aim box. */
  aimAdd(wx: number, wz: number): void {
    const v = this.camera.view;
    for (let i = 0; i < 4; i++) {
      const x = wx + (i & 1 ? 0.5 : -0.5);
      const z = wz + (i & 2 ? 0.5 : -0.5);
      const vx = v[0]! * x + v[8]! * z + v[12]!;
      const vy = v[1]! * x + v[9]! * z + v[13]!;
      if (vx < this.ax0) this.ax0 = vx;
      if (vx > this.ax1) this.ax1 = vx;
      if (vy < this.ay0) this.ay0 = vy;
      if (vy > this.ay1) this.ay1 = vy;
    }
    // A unit on the tile, and its health plate.
    const head = v[1]! * wx + v[5]! * HEAD + v[9]! * wz + v[13]!;
    if (head > this.ay1) this.ay1 = head;
  }

  aimFrame(maxZoom: number): void {
    if (this.u0 <= 0 || this.fw <= 0 || this.ax1 < this.ax0) return;
    const w = Math.max(1e-6, this.ax1 - this.ax0);
    const hgt = Math.max(1e-6, this.ay1 - this.ay0);
    const roomX = Math.max(1, this.fw - 2 * AIM_PAD);
    const roomY = Math.max(1, this.fh - this.topBand - 2 * AIM_PAD);
    const z = Math.min(maxZoom, MAX_ZOOM, (roomX * this.u0) / w, (roomY * this.u0) / hgt);
    if (z < FOCUS_MIN) {
      this.resetView();
      return;
    }
    const u = this.u0 / z;
    this.zoomTo = z;
    // The box's centre goes to the centre of the free rect under the banner band.
    this.panXTo = (this.ax0 + this.ax1) / 2 - this.bcx;
    this.panYTo = (this.ay0 + this.ay1) / 2 - this.bcy - (this.offY / z - this.topBand / 2) * u;
    this.clampPan();
  }

  /** Pinch or wheel: scale by `factor` keeping CSS px point (px, py) still, at once. */
  zoomAt(px: number, py: number, factor: number): void {
    if (this.u0 <= 0) return;
    const z0 = this.zoom;
    const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z0 * factor));
    const u = this.u0 / z0;
    const u1 = this.u0 / z1;
    const fcx = this.fx + this.fw / 2;
    const fcy0 = this.fy + this.fh / 2 + this.offY / z0;
    const fcy1 = this.fy + this.fh / 2 + this.offY / z1;
    this.zoomTo = z1;
    this.panXTo = this.panX + (px - fcx) * (u - u1);
    this.panYTo = this.panY + (fcy0 - py) * u - (fcy1 - py) * u1;
    this.clampPan();
    this.settle();
  }

  update(dt: number): void {
    const k = this.snap ? 1 : 1 - Math.exp(-EASE * dt);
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
      this.topBand === this.fb &&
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
    this.fb = this.topBand;
    // Width-bound with height to spare: raise the pitch until the frame fills the height (the
    // needed height grows with pitch, so bisect), up to 45°.
    const ux = this.bw / Math.max(1, fw - 2 * EDGE_X);
    let pitch = PITCH;
    if (this.heightAt(PITCH_MAX, ux) <= fh) pitch = PITCH_MAX;
    else if (this.heightAt(PITCH, ux) < fh) {
      let lo = PITCH;
      let hi = PITCH_MAX;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (this.heightAt(mid, ux) <= fh) lo = mid;
        else hi = mid;
      }
      pitch = lo;
    }
    if (Math.abs(pitch - this.pitch) > 1e-6) this.aim(pitch);
    // Zoom 1: the frame fits the free rect inside the edges, and its land clears the banner
    // band (the headroom above the land may overlap it).
    const slack = this.boxTop - this.landTop;
    const u0 = Math.max(
      ux,
      this.bh / Math.max(1, fh - 2 * EDGE_Y),
      (this.bh - slack) / Math.max(1, fh - EDGE_Y - this.topBand),
    );
    const edge = Math.max(EDGE_Y, this.topBand - slack / u0);
    this.u0 = u0;
    // Centre the frame in what is left, or lower it just enough to clear the band.
    const boxPx = this.bh / u0;
    this.offY = Math.max(0, edge + boxPx / 2 - fh / 2);
    this.clampPan();
    const u = this.u0 / this.zoom;
    this.unitsPerPx = u;
    // The centre (board centre plus pan) lands on the free rect's centre, less the band shift
    // (which fades as you zoom in, where the pan clamp already keeps the board in view).
    const cx = this.bcx + this.panX;
    const cy = this.bcy + this.panY;
    const fcx = fx + fw / 2;
    const fcy = fy + fh / 2 + this.offY / this.zoom;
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

  /** A tile's width across its diamond at zoom 1, CSS px (0 before the first fit). */
  get tileBasePx(): number {
    return this.u0 > 0 ? Math.SQRT2 / this.u0 : 0;
  }

  /** The on-screen size of one tile's top (CSS px across its diamond, x and y). */
  tileSizePx(): { w: number; h: number } {
    // A tile's top diamond spans sqrt(2) view units across and sqrt(2)·sin(pitch) down.
    return {
      w: Math.SQRT2 / this.unitsPerPx,
      h: (Math.SQRT2 * Math.sin(this.pitch)) / this.unitsPerPx,
    };
  }
}
