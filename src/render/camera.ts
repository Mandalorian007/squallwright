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
import { kickAt } from './impact';
import type { BoardSpace } from './layout';

const YAW = Math.PI / 4;
const CAM_DIST = 40;
/** A select focus this close to the whole board is not worth the camera moving. */
const FOCUS_MIN = 1.12;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 2.5;
/** Easing rate (1/s): the view covers ~95% of the way in 0.3 s. */
const EASE = 10;
/** CSS px a side corner tile's centre keeps inside the free rect while the crop pans (frame8). */
const CROP_PAN_KEEP = 2;
/** CSS px the kept span's end tiles keep from the free rect's sides (frame9). */
export const KEEP_PX = 4;
/**
 * How much of each kept end tile's half-width the portrait crop keeps on screen. Frame9 kept them
 * whole (1); polish14 kept only the middle half (0.5) for bigger tiles, but at 390 px that cut a
 * wright on a side tip in half (Osric on mill-dam) and slid a tip spawn's words off its ripple.
 * edges16: whole again. Only maps with something on a tip pay for it (~2-4 px of tile at 390);
 * an empty tip still runs off (PORTRAIT_CROP_KEEP), and a pick's lit tiles join the span
 * (src/render/index.ts `follow`).
 */
export const KEEP_HALF = 1;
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
   * Phone portrait (D-030c-2, board3): when the width binds, the land may run past the free
   * rect's sides until a tile is `cropTile` px across, but never so far that the two side corner
   * tiles' centres sit less than `cropKeep` px inside it (negative: that many px past it). The
   * diamond's side tips are single tiles, so this crops little and buys bigger tiles from the
   * spare height; `keepInView` pans the action back on screen. A board whose tiles already reach
   * `cropTile` is not cropped. NaN `cropKeep`: off (the default).
   */
  cropKeep = Number.NaN;
  /**
   * camera17: CSS px the land's side tips keep from the free rect's sides when the width binds.
   * EDGE_X by default; phone portrait shows the whole board at a fixed frame (D-030d) and gives
   * the tips a thinner margin so the tiles come out tappable at 360 px.
   */
  edgeX = EDGE_X;
  private fex = EDGE_X;
  /** The tile size across (CSS px) the crop stops at. */
  cropTile = 56;
  private fck = Number.NaN;
  private fct = 0;
  /**
   * Frame9: the view-x span (view units, tile centres) of what must stay wholly on screen: the
   * houses, units, spawn marks and chasms (`setKeep`). With it set, the crop (on whenever
   * `cropKeep` is a number) fits that span, each end tile (`KEEP_HALF` of it) plus `KEEP_PX`, into the free
   * rect's width instead of the frame8 corner rule: only empty side tips ever run off. NaN: unset.
   */
  private kx0 = Number.NaN;
  private kx1 = Number.NaN;
  /** Ease the next solve's scale change from the view on screen (a grown keep span). */
  private easeNext = false;
  /**
   * World units of the island's side the frame keeps under the land's near edge (frame8: phone
   * landscape keeps the whole cliff on screen; `fitFrame` must be given the same).
   */
  get skirt(): number {
    return this.skirtH;
  }
  set skirt(v: number) {
    if (v === this.skirtH) return;
    this.skirtH = v;
    this.measureBoard();
  }
  private skirtH = SKIRT;
  /**
   * Frame8: sit the frame on the free rect's bottom instead of centring it, so the spare height
   * of a tall free rect (phone portrait) is sky over the board, not a gap between the board and
   * the bars under it.
   */
  alignBottom = false;
  private fab = false;
  /**
   * polish14 (phone portrait): CSS px from the free rect's top to the land's top tip, NaN off. The
   * 8×8 diamond is width-bound on a tall phone, so ~150 px of the free rect's height is always
   * spare; frame8 put it all over the board as sky, centring split it. With this set the land
   * sits just under the help line (the tallest unit on the far tile still clear of it, EDGE_Y)
   * and the spare goes below, beside the card lane that a pick fills.
   */
  alignTop = Number.NaN;
  private fat = Number.NaN;
  /** Counts layout solves (a resize, a new board, the HUD's free rect moving). */
  layouts = 0;
  /** Reduced motion: jump to each zoom and pan goal instead of easing. */
  snap = false;
  private readonly sizeOut = { w: 0, h: 0 };
  /**
   * impact7: the camera kick (feel7 A3), additive on the pan, outside the ease. Screen dir
   * (CSS px, +y down), peak px, length ms, age s; the offset now, and as last fitted.
   */
  private kdx = 0;
  private kdy = 0;
  private kpx = 0;
  private kms = 0;
  private kt = 0;
  private kox = 0;
  private koy = 0;
  private fkx = 0;
  private fky = 0;
  /**
   * bossfeel15: a short push-in (a boss's fall). The view it left (zoom, pan targets) and the
   * seconds left before it eases back there. Only playback starts one, never an aim.
   */
  private pushLeft = 0;
  private readonly pushFrom = new Float64Array(3);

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
    y0 -= v[5]! * this.skirtH;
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
    return Math.max(EDGE_Y + head / u, this.topBand) + (land + this.skirtH * c) / u + EDGE_Y;
  }

  /** A world point's view x (view units; the yaw alone sets it, so any pitch gives the same). */
  viewX(wx: number, wz: number): number {
    const v = this.camera.view;
    return v[0]! * wx + v[8]! * wz + v[12]!;
  }

  /**
   * Frame9: the span of tile centres (view x, `viewX`) that the portrait crop keeps wholly on
   * screen; NaN clears it. A change refits; with `ease`, the scale eases from the view on screen
   * to the new fit (a zoom out mid-battle never jumps).
   */
  setKeep(x0: number, x1: number, ease = false): void {
    if (Object.is(x0, this.kx0) && Object.is(x1, this.kx1)) return;
    this.kx0 = x0;
    this.kx1 = x1;
    this.easeNext = ease && this.u0 > 0;
    this.layoutDirty = true;
  }

  /** The kept span's width in CSS px at zoom 1, tile centres (tests, probes). NaN: unset. */
  get keepSpanPx(): number {
    return this.u0 > 0 ? (this.kx1 - this.kx0) / this.u0 : Number.NaN;
  }

  /** Ease towards zoom `z` (1..2.5), centred on world point (wx, wz) if given. */
  setZoom(z: number, wx?: number, wz?: number, wy = 0): void {
    const st = this.st;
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
    this.st[PXT] = this.st[PXT]! - dx * this.unitsPerPx;
    this.st[PYT] = this.st[PYT]! + dy * this.unitsPerPx;
    this.clampPan();
  }

  /**
   * Ease the pan just far enough that the CSS px box [x0, x1] × [y0, y1] (measured in the view
   * now on screen) sits inside the free rect less `margin`, as the view will stand once its pan
   * eases home. A box larger than the rect keeps (ax, ay) inside it instead. The pan clamp still
   * holds, so a box at the board's edge stops where the board does. Returns whether it moved.
   */
  keepInView(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    ax: number,
    ay: number,
    margin: number,
  ): boolean {
    if (this.u0 <= 0 || this.fw <= 0) return false;
    const st = this.st;
    const u = this.unitsPerPx;
    // Where the box will be once the eased pan reaches its target (px; view x right, y up).
    const sx = -(st[PXT]! - st[PX]!) / u;
    const sy = (st[PYT]! - st[PY]!) / u;
    let dx = shift(x0 + sx, x1 + sx, ax + sx, this.fx + margin, this.fx + this.fw - margin);
    let dy = shift(y0 + sy, y1 + sy, ay + sy, this.fy + margin, this.fy + this.fh - margin);
    // Under half a px is rounding, not a reason to move.
    if (Math.abs(dx) < 0.5) dx = 0;
    if (Math.abs(dy) < 0.5) dy = 0;
    if (dx === 0 && dy === 0) return false;
    const px = st[PXT]!;
    const py = st[PYT]!;
    this.panBy(dx, dy);
    return st[PXT] !== px || st[PYT] !== py;
  }

  /**
   * edges16: ease the pan x by the least move that puts the tiles whose centres span view x
   * [v0, v1] wholly on screen, `margin` CSS px inside the free rect's sides, at the target zoom.
   * Measured in view units, so it holds while a grown keep span still eases the scale (a px box
   * read off the screen mid-ease is at the wrong scale). A span wider than the rect (a pinch
   * zoom) keeps the tile at view x `anchor` whole instead, or with no anchor leaves the pan be.
   * Returns whether the span fits.
   */
  keepSpanInView(v0: number, v1: number, margin: number, anchor = Number.NaN): boolean {
    if (this.u0 <= 0 || this.fw <= 0 || !(v1 >= v0)) return false;
    const st = this.st;
    const u = this.u0 / st[ZT]!;
    const h = Math.SQRT2 / 2;
    const room = (this.fw / 2 - margin) * u;
    // Screen x of view x v (pan target p): fcx + (v - bcx - p) / u.
    const hi = v0 - h - this.bcx + room;
    const lo = v1 + h - this.bcx - room;
    const p = st[PXT]!;
    // (Half a px of slack: the fit sizes the span to fit exactly.)
    const fits = lo <= hi + 0.5 * u;
    if (fits) st[PXT] = Math.max(Math.min(lo, hi), Math.min(hi, p));
    else if (Number.isNaN(anchor)) return false;
    else {
      const a = anchor - this.bcx;
      st[PXT] = Math.max(a + h - room, Math.min(a - h + room, p));
    }
    this.clampPan();
    return fits;
  }

  /** Ease the pan back to the base fit, keeping the zoom (integrate refine3: frameUnits). */
  homePan(): void {
    this.st[PXT] = 0;
    this.st[PYT] = 0;
    this.clampPan();
  }

  /**
   * bossfeel15: ease in to `scale` times the current zoom on world point (wx, wy, wz), hold for
   * `s` seconds, then ease back to the view it left. A pinch or reset ends it where it is.
   */
  push(scale: number, wx: number, wz: number, wy: number, s: number): void {
    const st = this.st;
    if (this.pushLeft <= 0) {
      this.pushFrom[0] = st[ZT]!;
      this.pushFrom[1] = st[PXT]!;
      this.pushFrom[2] = st[PYT]!;
    }
    this.pushLeft = s;
    this.setZoom(this.pushFrom[0]! * scale, wx, wz, wy);
  }

  /** Whether a push-in is holding (tests, probes). */
  get pushing(): boolean {
    return this.pushLeft > 0;
  }

  resetView(): void {
    this.pushLeft = 0;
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
   * Before the first fit (no free rect yet) the old loose clamp applies.
   */
  private clampPan(): void {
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
      // Frame9: with a keep span, a drag pans as far as the land overhangs (the cropped tips
      // are empty, and a drag may show them whole). Frame8: the portrait crop at zoom 1 pans only while both side corner tiles keep their
      // centres CROP_PAN_KEEP px inside the free rect (every tile stays tappable, and the framing
      // never slides more than a few px), or, for a crop that puts them off screen, just far
      // enough to bring one of them in.
      if (!Number.isNaN(this.cropKeep) && Number.isNaN(this.kx0) && st[ZT] === MIN_ZOOM) {
        const reach = this.bw / 2 - Math.SQRT2 / 2;
        const both = (this.fw / 2 - CROP_PAN_KEEP) * u - reach;
        lx = Math.min(lx, Math.max(0, both, (CROP_PAN_KEEP - this.cropKeep) * u));
      }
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

  /** Pinch or wheel: scale by `factor` keeping CSS px point (px, py) still, at once. */
  zoomAt(px: number, py: number, factor: number): void {
    if (this.u0 <= 0) return;
    const st = this.st;
    this.pushLeft = 0;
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

  /**
   * A directional kick (impact7): the board jolts `px` CSS px along screen dir (dx, dy) and
   * springs back with one overshoot over `ms`. A kick while one plays keeps the larger.
   */
  kick(dx: number, dy: number, px: number, ms: number): void {
    const now = this.kpx * Math.abs(kickAt(this.kt, this.kms));
    if (px < now) return;
    this.kdx = dx;
    this.kdy = dy;
    this.kpx = px;
    this.kms = ms;
    this.kt = 0;
    this.kox = dx * px;
    this.koy = dy * px;
  }

  /** The kick's offset now, CSS px (tests, probes). */
  get kickOffset(): { x: number; y: number } {
    return { x: this.kox, y: this.koy };
  }

  /** Ease the view towards its target. Allocation-free. */
  update(dt: number): void {
    if (this.pushLeft > 0) {
      this.pushLeft -= dt;
      if (this.pushLeft <= 0) {
        this.st[ZT] = this.pushFrom[0]!;
        this.st[PXT] = this.pushFrom[1]!;
        this.st[PYT] = this.pushFrom[2]!;
      }
    }
    if (this.kpx > 0) {
      this.kt += dt;
      const k = kickAt(this.kt, this.kms);
      if (k === 0 && this.kt * 1000 >= this.kms) this.kpx = 0;
      this.kox = this.kdx * this.kpx * k;
      this.koy = this.kdy * this.kpx * k;
    }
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
      this.edgeX !== this.fex ||
      this.alignBottom !== this.fab ||
      !Object.is(this.alignTop, this.fat) ||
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
      this.fex = this.edgeX;
      this.fab = this.alignBottom;
      this.fat = this.alignTop;
      this.solveLayout();
      this.layoutDirty = false;
      this.layouts++;
      st[FZ] = -1;
    } else if (
      st[Z] === st[FZ] &&
      st[PX] === st[FPX] &&
      st[PY] === st[FPY] &&
      this.kox === this.fkx &&
      this.koy === this.fky
    ) {
      return;
    }
    this.fkx = this.kox;
    this.fky = this.koy;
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
    // The kick moves the board's content along its dir: the view goes the other way.
    const left = this.bcx + st[PX]! - (fcx + this.kox) * u;
    const top = this.bcy + st[PY]! + (fcy + this.koy) * u;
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
    let ux = this.bw / Math.max(1, fw - 2 * this.edgeX);
    // The crop (portrait): grow to `cropTile` px tiles, but the side corner tiles' centres (half
    // a tile in from the land's tips) stop `cropKeep` px inside the free rect.
    const keep = this.cropKeep;
    if (!Number.isNaN(keep) && this.cropTile > 0) {
      // Frame8: the side corner tiles' centres stay `cropKeep` px inside (every tile tappable).
      const reach = this.bw / 2 - Math.SQRT2 / 2;
      let need = reach / Math.max(1, fw / 2 - keep);
      if (!Number.isNaN(this.kx0) && !Number.isNaN(this.kx1)) {
        // Frame9: and the kept span's end tiles (KEEP_HALF of a half tile past each centre), KEEP_PX in,
        // with one pan that also keeps both corner centres `keep` in: the span fits, and each
        // end of it fits beside the opposite corner. A pan that brings the span on screen by the
        // least move (`keepInView`) then never pushes a corner's centre off.
        const a = this.kx0 - this.bcx - (KEEP_HALF * Math.SQRT2) / 2;
        const b = this.kx1 - this.bcx + (KEEP_HALF * Math.SQRT2) / 2;
        const side = Math.max(1, fw - KEEP_PX - keep);
        need = Math.max(
          need,
          (b - a) / Math.max(1, fw - 2 * KEEP_PX),
          (b + reach) / side,
          (reach - a) / side,
        );
      }
      ux = Math.min(ux, Math.max(need, Math.SQRT2 / this.cropTile));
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
    // Frame9: a grown keep span eases out from the scale on screen (zoom below 1 for a moment).
    const st = this.st;
    if (this.easeNext && this.u0 > 0 && !this.snap && st[ZT] === MIN_ZOOM) {
      st[Z] = Math.min(MAX_ZOOM, (u0 * st[Z]!) / this.u0);
    }
    this.easeNext = false;
    this.u0 = u0;
    // Centre the frame in what is left, or lower it just enough to clear the band.
    const boxPx = this.bh / u0;
    this.offY = Math.max(0, edge + boxPx / 2 - fh / 2);
    if (this.alignBottom) this.offY = Math.max(this.offY, fh / 2 - boxPx / 2 - EDGE_Y);
    else if (!Number.isNaN(this.alignTop)) {
      // The land's tip `alignTop` px down, the box's top (the far unit's head) no higher than
      // `edge`, and never lower than the bottom-aligned frame.
      const top = Math.max(edge, this.alignTop - slack / u0);
      this.offY = Math.min(top + boxPx / 2 - fh / 2, fh / 2 - boxPx / 2 - EDGE_Y);
    }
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

/**
 * The px to move a span [a, b] (anchor `c` inside it) so it lies inside [lo, hi]; a span wider
 * than that keeps its anchor inside instead. 0 when it already fits.
 */
export function shift(a: number, b: number, c: number, lo: number, hi: number): number {
  // Half a px of rounding: a span the fit sized to fit exactly still fits (frame9).
  if (b - a > hi - lo + 0.5) {
    if (c < lo) return lo - c;
    if (c > hi) return hi - c;
    return 0;
  }
  if (a < lo) return lo - a;
  if (b > hi) return hi - b;
  return 0;
}
