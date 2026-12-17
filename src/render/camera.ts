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
import { AimSolver } from './aim';
import { EDGE_X, EDGE_Y, HEAD, PITCH, PITCH_MAX, SKIRT } from './frame';
import type { BoardSpace } from './layout';

const YAW = Math.PI / 4;
const CAM_DIST = 40;
/** Clear CSS px kept between the lit tiles and the screen's edges when the camera frames them. */
const AIM_PAD = 10;
/** A select focus this close to the whole board is not worth the camera moving. */
const FOCUS_MIN = 1.12;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 2.5;
/** Easing rate (1/s): the view covers ~95% of the way in 0.3 s. */
const EASE = 10;
const ORIGIN = [0, 0, 0] as const;
const UP = [0, 1, 0] as const;

/** Slots of the eased view state (one Float64Array, so the hot path stores no boxed numbers). */
const Z = 0;
const ZT = 1;
const PX = 2;
const PY = 3;
const PXT = 4;
const PYT = 5;
/** Last fitted view: zoom, pan x, pan y. */
const FZ = 6;
const FPX = 7;
const FPY = 8;

export interface FreeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class BoardCamera {
  readonly camera: Camera;
  private readonly proj = mat4.create();
  private readonly eye = new Float64Array(3);
  private readonly pt: CameraPoint = { x: 0, y: 0, z: 0 };
  readonly ray: Ray = createRay();
  /** Board centre and half-extent in view space (x right, y up), at zoom 1. */
  private bcx = 0;
  private bcy = 0;
  private bw = 1;
  private bh = 1;
  /** Zoom and pan, current and target (pan in view units, added to the centre). */
  private readonly st = new Float64Array(9);
  /** Last fitted inputs: refit only when they change. */
  private cw = 0;
  private ch = 0;
  private fx = 0;
  private fy = 0;
  private fw = 0;
  private fh = 0;
  private layoutDirty = true;
  /** The aim zoom's solver (tap4): lit tiles, things to keep clear, the HUD's rects. */
  readonly aimer = new AimSolver();
  /** True while the view is an aim frame: the pan clamp leaves it be. */
  private aimed = false;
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
  /**
   * The steepest pitch the fit may rise to when the width binds (radians). 45° by default;
   * phone portrait raises it so the tall free rect buys taller tiles (tap4).
   */
  pitchMax = PITCH_MAX;
  private fpm = -1;
  /**
   * Phone portrait (D-030c-2): when the width binds, the land may run past the free rect's sides
   * until a tile is `cropTile` px across, but never so far that the two side corner tiles'
   * centres sit less than `cropKeep` px inside it. The diamond's side tips are single tiles, so
   * this crops little and buys bigger tiles from the spare height. A board whose tiles already
   * reach `cropTile` is not cropped. NaN or negative `cropKeep`: off (the default).
   */
  cropKeep = Number.NaN;
  /** The tile size across (CSS px) the crop stops at. */
  cropTile = 56;
  private fck = Number.NaN;
  private fct = 0;
  /** Reduced motion: jump to each zoom and pan goal instead of easing. */
  snap = false;
  private readonly sizeOut = { w: 0, h: 0 };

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
    this.st[Z] = 1;
    this.st[ZT] = 1;
    this.st[FZ] = -1;
    this.st[FPX] = Number.NaN;
    this.st[FPY] = Number.NaN;
    this.aim(PITCH);
  }

  /** The current (eased) zoom. */
  get zoom(): number {
    return this.st[Z]!;
  }

  /** Point the camera down at `pitch` and re-measure the board's box. */
  private aim(pitch: number): void {
    this.pitch = pitch;
    const e = this.eye;
    e[0] = Math.sin(YAW) * Math.cos(pitch) * CAM_DIST;
    e[1] = Math.sin(pitch) * CAM_DIST;
    e[2] = Math.cos(YAW) * Math.cos(pitch) * CAM_DIST;
    this.camera.lookAt(e, ORIGIN, UP);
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
    this.layoutDirty = true;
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
    const st = this.st;
    this.aimed = false;
    st[ZT] = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    if (wx !== undefined && wz !== undefined) {
      const v = this.camera.view;
      const vx = v[0]! * wx + v[4]! * wy + v[8]! * wz + v[12]!;
      const vy = v[1]! * wx + v[5]! * wy + v[9]! * wz + v[13]!;
      st[PXT] = vx - this.bcx;
      st[PYT] = vy - this.bcy;
    } else if (st[ZT] === 1) {
      st[PXT] = 0;
      st[PYT] = 0;
    }
    this.clampPan();
  }

  /** Pan by a drag of (dx, dy) CSS px: the board follows the finger. */
  panBy(dx: number, dy: number): void {
    this.aimed = false;
    this.st[PXT] = this.st[PXT]! - dx * this.unitsPerPx;
    this.st[PYT] = this.st[PYT]! + dy * this.unitsPerPx;
    this.clampPan();
  }

  resetView(): void {
    this.aimed = false;
    this.st[ZT] = 1;
    this.st[PXT] = 0;
    this.st[PYT] = 0;
  }

  /** Snap the eased view to its target (sync, tests). */
  settle(): void {
    const st = this.st;
    st[Z] = st[ZT]!;
    st[PX] = st[PXT]!;
    st[PY] = st[PYT]!;
  }

  /** The current pitch, radians (30° landscape, up to `pitchMax` in a tall free rect). */
  get currentPitch(): number {
    return this.pitch;
  }

  get targetZoom(): number {
    return this.st[ZT]!;
  }

  /**
   * Keep the board filling the view: pan only as far as the zoomed board overhangs the free
   * rect (plus the margin), so a focus near an edge stops at the edge instead of clipping it.
   * Before the first fit (no free rect yet) the old loose clamp applies. An aim frame (tap4) is
   * left as solved: it already keeps what matters on screen and clear of the HUD.
   */
  private clampPan(): void {
    if (this.aimed) return;
    const st = this.st;
    let lx = this.bw / 2;
    let ly = this.bh / 2;
    if (this.u0 > 0 && this.fw > 0) {
      const u = this.u0 / st[ZT]!;
      const mx = EDGE_X * u;
      const my = EDGE_Y * u;
      // A zoomed board that fits the rect's width keeps both corners inside it (under a side
      // rail is out of sight); wider than the rect, it pans as far as it overhangs plus margin.
      const over = (this.bw - this.fw * u) / 2;
      lx = over <= 0 ? Math.min(-over, mx) : over + mx;
      ly = Math.max(0, (this.bh - this.fh * u) / 2 + my);
    }
    st[PXT] = Math.max(-lx, Math.min(lx, st[PXT]!));
    st[PYT] = Math.max(-ly, Math.min(ly, st[PYT]!));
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
   * The aim zoom (board5, tap4): frame a wright and the tiles lit for her. `aimBegin`, then
   * `aimAdd` for each lit tile, `aimKeep` for each unit and house that must never sit under the
   * HUD, `aimRect` for each HUD rect, then `aimFrame`. The camera eases to the largest zoom (up
   * to `maxZoom`) at which every lit tile is on screen and clear of the HUD, and nothing kept
   * is under it (src/render/aim.ts); where that is hardly a zoom at all it shows the whole
   * board instead. So a tile that was added is never off screen or covered.
   */
  aimBegin(): void {
    this.aimer.begin();
    this.aimer.clearRects();
  }

  /** Add the tile whose centre is world (wx, wz) to the aim. */
  aimAdd(wx: number, wz: number): void {
    const v = this.camera.view;
    const a = this.aimer;
    for (let i = 0; i < 4; i++) {
      const x = wx + (i & 1 ? 0.5 : -0.5);
      const z = wz + (i & 2 ? 0.5 : -0.5);
      a.span(v[0]! * x + v[8]! * z + v[12]!, v[1]! * x + v[9]! * z + v[13]!);
    }
    a.tile(v[0]! * wx + v[8]! * wz + v[12]!, v[1]! * wx + v[9]! * wz + v[13]!);
    // A unit on the tile, and its health plate.
    a.span(v[0]! * wx + v[8]! * wz + v[12]!, v[1]! * wx + v[5]! * HEAD + v[9]! * wz + v[13]!);
  }

  /** A world point (a unit's feet or body, a house) that may leave the screen but not hide. */
  aimKeep(wx: number, wy: number, wz: number): void {
    const v = this.camera.view;
    this.aimer.keepOut(
      v[0]! * wx + v[4]! * wy + v[8]! * wz + v[12]!,
      v[1]! * wx + v[5]! * wy + v[9]! * wz + v[13]!,
    );
  }

  /**
   * A world point that must stay on screen and clear of the HUD while aimed (aim5): a unit's
   * feet, body or plate, a house, a tile a threat hits.
   */
  aimMust(wx: number, wy: number, wz: number): void {
    const v = this.camera.view;
    this.aimer.mustSee(
      v[0]! * wx + v[4]! * wy + v[8]! * wz + v[12]!,
      v[1]! * wx + v[5]! * wy + v[9]! * wz + v[13]!,
    );
  }

  /** A HUD rect (CSS px, relative to the canvas) the aim keeps its tiles and units out of. */
  aimRect(x: number, y: number, w: number, h: number): void {
    this.aimer.rect(x, y, w, h);
  }

  aimFrame(maxZoom: number): void {
    if (this.u0 <= 0 || this.fw <= 0) return;
    const a = this.aimer;
    // The banner band (portrait) is HUD too, while it shows.
    if (this.topBand > 0) a.rect(this.fx, this.fy, this.fw, this.topBand);
    const half = Math.SQRT2 / this.u0 / 2;
    const idealX = this.fx + this.fw / 2;
    const idealY = this.fy + this.topBand + (this.fh - this.topBand) / 2;
    const zMax = Math.min(maxZoom, MAX_ZOOM);
    const ok =
      zMax >= FOCUS_MIN &&
      a.solve(
        this.u0,
        zMax,
        FOCUS_MIN,
        this.cw,
        this.ch,
        AIM_PAD,
        idealX,
        idealY,
        half,
        half * Math.sin(this.pitch),
      );
    if (!ok) {
      this.resetView();
      return;
    }
    // Turn the solved screen placement into a pan: at zoom z the projection puts view point
    // (bcx + pan) at the free rect's centre (lowered by offY / z).
    const st = this.st;
    const z = a.z;
    const u = this.u0 / z;
    const fcx = this.fx + this.fw / 2;
    const fcy = this.fy + this.fh / 2 + this.offY / z;
    st[ZT] = z;
    st[PXT] = a.left + fcx * u - this.bcx;
    st[PYT] = a.top - fcy * u - this.bcy;
    this.aimed = true;
  }

  /** Whether the view is an aim frame (no pinch or drag since). */
  get aiming(): boolean {
    return this.aimed;
  }

  /** Pinch or wheel: scale by `factor` keeping CSS px point (px, py) still, at once. */
  zoomAt(px: number, py: number, factor: number): void {
    if (this.u0 <= 0) return;
    const st = this.st;
    this.aimed = false;
    const z0 = st[Z]!;
    const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z0 * factor));
    const u = this.u0 / z0;
    const u1 = this.u0 / z1;
    const fcx = this.fx + this.fw / 2;
    const fcy0 = this.fy + this.fh / 2 + this.offY / z0;
    const fcy1 = this.fy + this.fh / 2 + this.offY / z1;
    st[ZT] = z1;
    st[PXT] = st[PX]! + (px - fcx) * (u - u1);
    st[PYT] = st[PY]! + (fcy0 - py) * u - (fcy1 - py) * u1;
    this.clampPan();
    this.settle();
  }

  /** Ease the view towards its target. Allocation-free. */
  update(dt: number): void {
    const st = this.st;
    const k = this.snap ? 1 : 1 - Math.exp(-EASE * dt);
    st[Z] = st[Z]! + (st[ZT]! - st[Z]!) * k;
    st[PX] = st[PX]! + (st[PXT]! - st[PX]!) * k;
    st[PY] = st[PY]! + (st[PYT]! - st[PY]!) * k;
    if (Math.abs(st[Z]! - st[ZT]!) < 1e-4) st[Z] = st[ZT]!;
    if (Math.abs(st[PX]! - st[PXT]!) < 1e-5) st[PX] = st[PXT]!;
    if (Math.abs(st[PY]! - st[PYT]!) < 1e-5) st[PY] = st[PYT]!;
  }

  /**
   * Refit the projection to a canvas of cw×ch CSS px with the free rect `free` (CSS px relative
   * to the canvas). Cheap when nothing changed: the pitch and scale are solved only when the
   * layout changes, and an eased zoom or pan only rewrites the projection. Allocation-free.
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
    const st = this.st;
    if (
      this.layoutDirty ||
      this.topBand !== this.fb ||
      this.pitchMax !== this.fpm ||
      !Object.is(this.cropKeep, this.fck) ||
      this.cropTile !== this.fct ||
      cw !== this.cw ||
      ch !== this.ch ||
      fx !== this.fx ||
      fy !== this.fy ||
      fw !== this.fw ||
      fh !== this.fh
    ) {
      this.cw = cw;
      this.ch = ch;
      this.fx = fx;
      this.fy = fy;
      this.fw = fw;
      this.fh = fh;
      this.fb = this.topBand;
      this.fpm = this.pitchMax;
      this.fck = this.cropKeep;
      this.fct = this.cropTile;
      this.solveLayout();
      this.layoutDirty = false;
      st[FZ] = -1;
    } else if (st[Z] === st[FZ] && st[PX] === st[FPX] && st[PY] === st[FPY]) {
      return;
    }
    st[FZ] = st[Z]!;
    st[FPX] = st[PX]!;
    st[FPY] = st[PY]!;
    const zoom = st[Z]!;
    const u = this.u0 / zoom;
    this.unitsPerPx = u;
    // The centre (board centre plus pan) lands on the free rect's centre, less the band shift
    // (which fades as you zoom in, where the pan clamp already keeps the board in view).
    const fcx = fx + fw / 2;
    const fcy = fy + fh / 2 + this.offY / zoom;
    const left = this.bcx + st[PX]! - fcx * u;
    const top = this.bcy + st[PY]! + fcy * u;
    // mat4.ortho(proj, left, left + cw·u, top − ch·u, top, 1, 2·CAM_DIST), written in place.
    const p = this.proj;
    const near = 1;
    const far = CAM_DIST * 2;
    p[0] = 2 / (cw * u);
    p[5] = 2 / (ch * u);
    p[10] = -1 / (far - near);
    p[12] = -(2 * left + cw * u) / (cw * u);
    p[13] = -(2 * top - ch * u) / (ch * u);
    p[14] = -near / (far - near);
    p[15] = 1;
    this.camera.setProjection(p);
  }

  /** Pitch, zoom-1 scale and band shift for the current free rect and board (layout only). */
  private solveLayout(): void {
    const fw = this.fw;
    const fh = this.fh;
    // Width-bound with height to spare: raise the pitch until the frame fills the height (the
    // needed height grows with pitch, so bisect), up to `pitchMax`.
    let ux = this.bw / Math.max(1, fw - 2 * EDGE_X);
    // The crop (portrait): grow to `cropTile` px tiles, but the side corner tiles' centres (half
    // a tile in from the land's tips) stop `cropKeep` px inside the free rect.
    const keep = this.cropKeep;
    if (keep >= 0 && this.cropTile > 0) {
      const reach = this.bw / 2 - Math.SQRT2 / 2;
      const corner = reach / Math.max(1, fw / 2 - keep);
      ux = Math.min(ux, Math.max(corner, Math.SQRT2 / this.cropTile));
    }
    const pmax = Math.max(PITCH, this.pitchMax);
    let pitch = PITCH;
    if (this.heightAt(pmax, ux) <= fh) pitch = pmax;
    else if (this.heightAt(PITCH, ux) < fh) {
      let lo = PITCH;
      let hi = pmax;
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

  /** A tile's height down its diamond at zoom 1, CSS px (0 before the first fit). */
  get tileBaseHeightPx(): number {
    return this.u0 > 0 ? (Math.SQRT2 * Math.sin(this.pitch)) / this.u0 : 0;
  }

  /** The on-screen size of one tile's top (CSS px across its diamond, x and y). Reused object. */
  tileSizePx(): { w: number; h: number } {
    // A tile's top diamond spans sqrt(2) view units across and sqrt(2)·sin(pitch) down.
    const o = this.sizeOut;
    o.w = Math.SQRT2 / this.unitsPerPx;
    o.h = (Math.SQRT2 * Math.sin(this.pitch)) / this.unitsPerPx;
    return o;
  }
}
