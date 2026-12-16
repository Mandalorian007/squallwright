/**
 * The render layer (C11 RenderLayer): the night diorama, its camera, picking, telegraphs,
 * preview drawing and event playback. `createRender(ctx)` builds it; the battle scene drives it.
 *
 * C11 as amended by D-021: `core` is the RenderCore, `camera` is the BoardCameraControl battle
 * drives (focus, panBy, zoomAt), and `tileTop` gives fx the height of a tile's top. Dev and
 * measure extras: `setZoom`, `panBy`, `resetView`, `tileSizePx`. See docs/workstreams/board.md.
 */
import { clonePostSettings, type PostSettings } from '@thunderclap-engine/engine/post';
import {
  createRenderCore,
  DEPTH_FORMAT,
  type Frame,
  Lights,
  type PointLight,
  type RenderCore,
} from '@thunderclap-engine/engine/render';
import { onReducedMotion, prefersReducedMotion } from '../game/a11y';
import type { SwCtx } from '../game/engine';
import { onResize, safeInsets } from '../game/mobile';
import type { BoardCameraControl, Pick, RenderLayer } from '../game/view';
import type { Coord, GameEvent, GameState, Preview, UnitId } from '../rules/types';
import { hudKeepouts } from '../ui/layout';
import { createAssets } from './assets';
import { boardQuery } from './board-query';
import { BoardCamera } from './camera';
import { HEX, lin, lin3 } from './colors';
import { Drawer } from './draw';
import { fitFrame, PITCH_MAX } from './frame';
import { HealthPips } from './health';
import { type Attacker, DIR_X, DIR_Y, intentTiles } from './intents';
import { BoardSpace, LAND_Y, SEA_Y, solidTop, standOf, topOf } from './layout';
import { BoardModel, type UnitView } from './model';
import { Occlusion, previewTouched, UNIT_FADE_ALPHA, type UnitBox } from './occlusion';
import { MARK_LAYER, Overlays } from './overlays';
import { Playback } from './playback';
import { drawUnit } from './stand-ins';
import { BARE_SNAP_DEPTH, diamondDepth, SNAP_RADIUS, TapTargets } from './tap';
import { Terrain } from './terrain';
import { createUnitModels, type ModelKind, type UnitModels, unitKindOf } from './units';

export { groupEvents, TIMING } from './playback';

/** What the battle lane can drive beyond C11 (D-012). */
/** The HUD step banner's height, CSS px (title and note), for the board's top band. */
const BANNER_H = 66;

export interface BoardView extends RenderLayer {
  /** The same object as `core` (kept for the dev scenes). */
  readonly renderCore: RenderCore;
  readonly camera: BoardCameraControl;
  tileTop(x: number, y: number): number;
  /** Ease to zoom `z` (1 = whole board, up to 2.5), centred on `focus` if given. */
  setZoom(z: number, focus?: Coord): void;
  /** Pan by a drag of (dx, dy) CSS px. */
  panBy(dx: number, dy: number): void;
  /** Ease back to the whole board. */
  resetView(): void;
  /** The current zoom (eased) and its target. */
  zoom(): { current: number; target: number };
  /** One tile's top diamond on screen now, CSS px (width across, height down). */
  tileSizePx(): { w: number; h: number };
  highlight(tiles: readonly Coord[] | null, unit: UnitId | null): void;
  /** True while playback is still moving things. */
  readonly busy: boolean;
}

/** The battle's post look (bloom for the three lights, ACES for hot lamps, a vignette). */
export function boardPost(): Partial<PostSettings> {
  return {
    bloom: {
      enabled: true,
      intensity: 0.75,
      threshold: 1.0,
      knee: 0.3,
      scatter: 0.7,
    } as PostSettings['bloom'],
    mist: { enabled: false, density: 0 } as PostSettings['mist'],
    godRays: { enabled: false, intensity: 0 } as PostSettings['godRays'],
    ao: {
      enabled: true,
      radius: 0.5,
      intensity: 1.0,
      bias: 0.03,
      power: 1.4,
    } as PostSettings['ao'],
    vignette: {
      enabled: true,
      intensity: 0.55,
      radius: 0.55,
      softness: 0.65,
      color: [0, 0.004, 0.005],
    } as PostSettings['vignette'],
    grade: {
      enabled: true,
      tonemap: 'aces',
      exposure: 1.1,
      saturation: 0.95,
      contrast: 1.08,
    } as PostSettings['grade'],
  };
}

/** Pick boxes: (half width, height) of a unit's silhouette in world units. */
const WRIGHT_BOX = { r: 0.3, h: 1.15 };
const DROWNED_BOX = { r: 0.42, h: 0.6 };
/** Off the board, a tap this close (CSS px) to a tile centre still picks it. */
const NEAREST_PX = 44;
/**
 * Phone portrait's steepest pitch (tap4): the screen is tall and the width binds, so a steeper
 * view turns the spare height into taller tiles (47 × 33 px at 45°, 47 × 39 at 56°).
 */
const PORTRAIT_PITCH_MAX = (56 * Math.PI) / 180;
/** A zoom-1 tile shorter than this (CSS px, a thumb) gets the aim zoom on a touch select. */
const AIM_TILE_PX = 44;
/** HUD rects the aim reads from the DOM (`.sw-hud`, `.sw-float`). */
const HUD_SELECTOR = '.sw-hud, .sw-float';
/** Most a unit's pick box rises above its feet, world units (per tile of size). */
const PICK_TALL = { wright: 1.0, drowned: 0.8 };
const boxMin = [0, 0, 0];
const boxMax = [0, 0, 0];

const AMBIENT = lin3('#6f8f9e', 0.6);
const MOON = lin3('#a9c2cc', 1.35);
const CLEAR = lin(HEX.deepSea, 1, 0.32);
const FLASH_FILL = [0, 0, 0, 1];
const MAX_UNIT_LIGHTS = 4;
/** The shell's backbuffer cap (src/game/engine.ts `surface.maxDpr`). */
const ENGINE_MAX_DPR = 2;
/**
 * Scene resolution on phones and tablets, in device px per CSS px. 1.5 against 2 took GPU p50
 * from 3.3 to 2.1 ms at 844x390 (board2 log); the edges stay clean at phone pixel density.
 */
const PHONE_DPR = 1.5;
/** AO spiral samples on phones and tablets (the engine's phone tier; default 12). */
const PHONE_AO_SAMPLES = 6;
const CHARGE_LIGHT = lin3(HEX.charge, 2.2);
const RIME_LIGHT = lin3(HEX.rime, 1.6);

export function createRender(ctx: SwCtx): BoardView {
  const renderer = ctx.renderer;
  const core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT });
  const prevCore = renderer.core;
  renderer.core = core;
  const prevCamera = ctx.camera;
  const prevPost = clonePostSettings(ctx.post.settings);
  ctx.post.set(boardPost());
  const prevAoSamples = ctx.post.quality.aoSamples;
  const prevScale = renderer.resolutionOptions.scale;

  const space = new BoardSpace();
  const model = new BoardModel();
  const assets = createAssets(renderer);
  const cam = new BoardCamera(space);
  ctx.setCamera(cam.camera);
  const drawer = new Drawer();
  const terrain = new Terrain(renderer, assets, model, space);
  // Reduced motion (a11y R4): the camera snaps to its goals and hit houses don't shake.
  const setMotion = (reduced: boolean): void => {
    cam.snap = reduced;
    terrain.motion = reduced ? 0 : 1;
    if (overlaysRef) overlaysRef.motion = reduced ? 0 : 1;
  };
  let overlaysRef: Overlays | null = null;
  setMotion(prefersReducedMotion());
  const offMotion = onReducedMotion(setMotion);
  const units: UnitModels = createUnitModels(renderer);
  const board = boardQuery(model);
  const overlays = new Overlays(assets, model, space, board);
  overlays.motion = terrain.motion;
  overlaysRef = overlays;
  // The Anchor's chain leaves its model's anchor ring on the lane's side (units2 ask 2).
  overlays.chainFrom = (id, dx, dz, out) => units.chainPointToward(id, dx, dz, out);
  // Preview glyphs stay on screen and clear of the HUD (glyph9): the camera projects them.
  overlays.toScreen = (x, y, z, out) => cam.toScreen(x, y, z, out);
  const playback = new Playback(model);
  const occl = new Occlusion(model, board);
  terrain.fade = occl.tileFade;
  /** Units the pending preview touches: never faded (units4). Refilled per preview. */
  const touched = new Set<UnitId>();
  const keepTouched = (preview: Preview | null): void => {
    previewTouched(model.units, preview?.state.battle?.units, touched);
    occl.keepIds = touched.size > 0 ? touched : null;
  };
  const lights = new Lights();
  lights.ambient.set(AMBIENT);
  lights.sun.direction = [-0.42, -0.7, -0.58];
  lights.sun.color = MOON;
  lights.sun.shadow = { extent: 9, size: 1024 };

  let time = 0;
  let see = 0;
  let seeTo = 0;
  let selection: {
    unit: UnitId;
    reach: readonly Coord[];
    targets: readonly Coord[];
  } | null = null;
  const scr = { px: 0, py: 0 };
  const canvas = ctx.surface.canvas;

  // The canvas size and the safe-area insets, read on resize only (no per-frame DOM reads).
  let cw = 0;
  let ch = 0;
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const measure = (): void => {
    cw = canvas.clientWidth || canvas.width;
    ch = canvas.clientHeight || canvas.height;
    const s = safeInsets();
    inset.top = s.top;
    inset.right = s.right;
    inset.bottom = s.bottom;
    inset.left = s.left;
  };
  measure();
  const offResize = onResize(measure);
  /** The board's space: the HUD's free rect, inside the safe area. Reused. */
  const fitRect = { x: 0, y: 0, width: 0, height: 0 };

  /** The whole screen inside the safe area: where a health plate may show in phone landscape. */
  const safeRect = { x: 0, y: 0, width: 0, height: 0 };
  let plateRect = fitRect;
  // Phone landscape (board5): the HUD sits in the screen's corners, and the board's outline is
  // fitted against its blocks (frame.ts). Solved when the screen or the board changes only.
  const snug = { x: 0, y: 0, width: 0, height: 0 };
  let snugKey = -1;

  const fitCamera = (): void => {
    if (cw <= 0 || ch <= 0) measure();
    const ff = ctx.ui.layout.formFactor;
    if (ff === 'phone-landscape' && space.w > 0) {
      // One number that moves when any input does (no per-frame string).
      const key =
        cw +
        ch * 4099 +
        (inset.top + inset.left * 31 + inset.right * 961) * 7.5 +
        inset.bottom * 0.37 +
        space.w * 0.011 +
        space.h * 0.0013;
      if (key !== snugKey) {
        snugKey = key;
        safeRect.x = inset.left;
        safeRect.y = inset.top;
        safeRect.width = Math.max(0, cw - inset.left - inset.right);
        safeRect.height = Math.max(0, ch - inset.top - inset.bottom);
        const keep = hudKeepouts(ff, cw, ch, inset) ?? [];
        overlays.glyphKeep = keep;
        const fr = fitFrame(safeRect, keep, space.w, space.h).rect;
        snug.x = fr.x;
        snug.y = fr.y;
        snug.width = fr.width;
        snug.height = fr.height;
      }
      fitRect.x = snug.x;
      fitRect.y = snug.y;
      fitRect.width = snug.width;
      fitRect.height = snug.height;
      plateRect = safeRect;
      overlays.glyphArea = safeRect;
      cam.topBand = 0;
      cam.pitchMax = PITCH_MAX;
      cam.fit(cw, ch, fitRect);
      budget(ff);
      return;
    }
    snugKey = -1;
    plateRect = fitRect;
    overlays.glyphArea = fitRect;
    overlays.glyphKeep = null;
    const f = ctx.ui.layout.freeRect;
    // A free rect too small to hold a board (layout not resolved yet) means the whole canvas.
    const useFree = f.width >= 120 && f.height >= 120;
    const x0 = Math.max(useFree ? f.x : 0, inset.left);
    const y0 = Math.max(useFree ? f.y : 0, inset.top);
    const x1 = Math.min(useFree ? f.x + f.width : cw, cw - inset.right);
    const y1 = Math.min(useFree ? f.y + f.height : ch, ch - inset.bottom);
    fitRect.x = x0;
    fitRect.y = y0;
    fitRect.width = Math.max(0, x1 - x0);
    fitRect.height = Math.max(0, y1 - y0);
    // The HUD's step banners (TELEGRAPH, the Drowned act) hang from the free rect's top; keep
    // the board's land below them. Banner: margin 6 (phone) or 12, ~66 px tall, plus a gap.
    // Only portrait floats them there: with rails they fill the HUD's own top band, off the board.
    const band = ff === 'phone-portrait' ? 6 + BANNER_H + 4 : 0;
    cam.topBand = useFree ? Math.max(0, f.y + band - y0) : 0;
    cam.pitchMax = ff === 'phone-portrait' ? PORTRAIT_PITCH_MAX : PITCH_MAX;
    cam.fit(cw, ch, fitRect);
    budget(ff);
  };

  // The aim zoom (board5, tap4): after a touch select has focused a wright, the camera frames
  // her and every tile lit for her (reach, then an armed ability's targets), so none is off
  // screen or under the HUD, and no unit or house ends up hidden under the HUD either. A pinch
  // or a drag hands the camera back to the player until the next select.
  let aimTile: Coord | null = null;
  let aimZoom = 1.5;
  /** Frames until the aim runs again with the HUD's settled rects (it changes on a select). */
  let aimAgain = 0;
  const keepBox: UnitBox = { cx: 0, cz: 0, r: 0, y0: 0, y1: 0 };
  const aimAt: Attacker = { x: 0, y: 0, size: 1, fx: 0, fy: 0 };
  /** A tile a threat hits (an intent's or a spawn's): its ring's corners and its badge. */
  const aimThreat = (x: number, y: number, _flags: number): void => {
    if (x < 0 || y < 0 || x >= model.w || y >= model.h) return;
    const t = model.tile(x, y);
    const top = t ? topOf(t.kind) : LAND_Y;
    const wx = space.wx(x);
    const wz = space.wz(y);
    cam.aimMust(wx - 0.45, top, wz);
    cam.aimMust(wx + 0.45, top, wz);
    cam.aimMust(wx, top, wz - 0.45);
    cam.aimMust(wx, top, wz + 0.45);
    // The "×N" badge stands beside its target, up to a roof's height over the tile and a
    // little to the right (overlays.ts `badges`).
    cam.aimMust(wx + 0.4, top + 1.15, wz - 0.4);
  };
  const hudRects = (): void => {
    const doc = canvas.ownerDocument;
    if (!doc || typeof doc.querySelectorAll !== 'function') return;
    const c = canvas.getBoundingClientRect();
    const els = doc.querySelectorAll<HTMLElement>(HUD_SELECTOR);
    for (let i = 0; i < els.length; i++) {
      const el = els[i]!;
      // Not `offsetParent`: it is null for every fixed-position widget.
      if (el.hidden) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) {
        continue;
      }
      // A box that covers most of the screen is a container, not a widget.
      if (r.width * r.height > 0.5 * cw * ch) continue;
      cam.aimRect(r.left - c.left, r.top - c.top, r.width, r.height);
    }
  };
  const aim = (): void => {
    const at = aimTile;
    if (!at) return;
    fitCamera();
    cam.aimBegin();
    cam.aimAdd(space.wx(at.x), space.wz(at.y));
    const sel = selection;
    if (sel) {
      for (let i = 0; i < sel.reach.length; i++) {
        const c = sel.reach[i]!;
        cam.aimAdd(space.wx(c.x), space.wz(c.y));
      }
      for (let i = 0; i < sel.targets.length; i++) {
        const c = sel.targets[i]!;
        cam.aimAdd(space.wx(c.x), space.wz(c.y));
      }
    }
    // While a wright is picked the player still sees every threat (aim5, amends tap4): every
    // unit (feet, both sides of its body, its head and plate), every house (its corners and
    // roof), every tile a Drowned intent hits (its diamond and the "×N" badge over it), every
    // spawn mark and every squall mark stays on screen and clear of the HUD.
    for (let i = 0; i < model.units.length; i++) {
      const u = model.units[i]!;
      if (u.gone || !unitBox(u, keepBox)) continue;
      const { cx, cz, r, y0, y1 } = keepBox;
      const ym = (y0 + y1) / 2;
      cam.aimMust(cx, y0, cz);
      cam.aimMust(cx, y1 + 0.25, cz);
      cam.aimMust(cx - r, ym, cz - r);
      cam.aimMust(cx + r, ym, cz + r);
      cam.aimMust(cx - r, ym, cz + r);
      cam.aimMust(cx + r, ym, cz - r);
      if (u.intent && u.side === 'drowned' && !u.frozen) {
        aimAt.x = Math.round(u.x);
        aimAt.y = Math.round(u.y);
        aimAt.size = u.size;
        aimAt.fx = u.x;
        aimAt.fy = u.y;
        intentTiles(aimAt, u.intent, aimThreat, board);
      }
    }
    for (let i = 0; i < model.spawns.length; i++) {
      const sp = model.spawns[i]!;
      aimThreat(sp.x, sp.y, 0);
    }
    // A squall's marked tiles: the lightning it will be.
    const card = model.card;
    if (card?.kind === 'squall') {
      for (let i = 0; i < card.marks.length; i++) aimThreat(card.marks[i]!.x, card.marks[i]!.y, 0);
    }
    for (let y = 0; y < model.h; y++) {
      for (let x = 0; x < model.w; x++) {
        const t = model.tile(x, y);
        if (t?.kind !== 'house') continue;
        const wx = space.wx(x);
        const wz = space.wz(y);
        const roof = solidTop(t.kind, false);
        const eave = standOf(t.kind);
        cam.aimMust(wx, LAND_Y, wz);
        cam.aimMust(wx, roof, wz);
        cam.aimMust(wx - 0.4, eave, wz + 0.4);
        cam.aimMust(wx + 0.4, eave, wz - 0.4);
        cam.aimMust(wx - 0.45, roof, wz - 0.45);
        cam.aimMust(wx + 0.45, LAND_Y, wz + 0.45);
      }
    }
    hudRects();
    // Tiles a thumb's height already (desktop, large tablets): the select focus's own cap
    // holds, and a board that fills its space does not move. Shorter tiles (every phone):
    // zoom in as far as the lit tiles, the units and the HUD allow, up to `aimZoom`.
    const comfy = cam.tileBaseHeightPx >= AIM_TILE_PX;
    cam.aimFrame(comfy ? Math.min(aimZoom, cam.focusCap()) : aimZoom);
  };

  // GPU budget on phones and tablets: the scene renders at most PHONE_DPR device px per CSS
  // px (the post stack upscales), and AO takes fewer samples. Changes on a resize or rotation
  // only; setResolution reallocates targets, so it runs when the target scale moves.
  let budgetScale = -1;
  const budget = (ff: string): void => {
    const small = ff !== 'desktop';
    const dpr = Math.min(ENGINE_MAX_DPR, globalThis.devicePixelRatio || 1);
    const scale = small ? Math.min(1, PHONE_DPR / dpr) : prevScale;
    if (scale === budgetScale) return;
    budgetScale = scale;
    renderer.setResolution({ scale });
    ctx.post.setQuality({ aoSamples: small ? PHONE_AO_SAMPLES : prevAoSamples });
  };

  const resize = (w: number, h: number): void => {
    if (w === space.w && h === space.h) return;
    space.resize(w, h);
    cam.measureBoard();
  };

  /** Height of the feet of a unit at float tile position (x, y) (lerped while moving). */
  const feetAt = (u: UnitView): number => {
    const x0 = Math.floor(u.x);
    const y0 = Math.floor(u.y);
    const fx = u.x - x0;
    const fy = u.y - y0;
    const h = (x: number, y: number): number => {
      const t = model.tile(x, y);
      return t ? standOf(t.kind) : LAND_Y;
    };
    const a = h(x0, y0);
    const b = fx > 0 ? h(x0 + 1, y0) : a;
    const c = fy > 0 ? h(x0, y0 + 1) : a;
    return a + (b - a) * fx + (c - a) * fy;
  };

  /** A unit's box for the occlusion pass: its model's measured box, or the stand-in's. */
  const unitBox = (u: UnitView, out: UnitBox): boolean => {
    out.cx = space.wx(u.x) + (u.size - 1) / 2;
    out.cz = space.wz(u.y) + (u.size - 1) / 2;
    if (units.has(u.id)) {
      if (!units.hitBox(u.id, boxMin, boxMax)) return false;
      const half = Math.max((boxMax[0]! - boxMin[0]!) / 2, (boxMax[2]! - boxMin[2]!) / 2);
      out.r = Math.min(Math.max(0.25, half), 0.4 * u.size);
      out.y0 = Math.max(boxMin[1]!, feetAt(u) + u.lift);
      out.y1 = boxMax[1]!;
      return true;
    }
    const box = u.side === 'wright' ? WRIGHT_BOX : DROWNED_BOX;
    const k = u.size === 2 ? 1.6 : 1;
    out.r = box.r * k + (u.size - 1) * 0.3;
    out.y0 = feetAt(u) + u.lift;
    out.y1 = out.y0 + box.h * k;
    return true;
  };
  // Health pips over every unit's head (readout): a DOM layer under the HUD.
  const headBox: UnitBox = { cx: 0, cz: 0, r: 0, y0: 0, y1: 0 };
  // Preview glyphs hang over the same head, past the plate (ux10).
  const glyphBox: UnitBox = { cx: 0, cz: 0, r: 0, y0: 0, y1: 0 };
  overlays.headOf = (u) =>
    unitBox(u, glyphBox) ? Math.max(0.4, glyphBox.y1 - feetAt(u) - u.lift) : 1;
  const health = new HealthPips(ctx.ui.layers.layout, (u, out) => {
    if (!unitBox(u, headBox)) return false;
    cam.toScreen(headBox.cx, headBox.y1, headBox.cz, out);
    return true;
  });

  /** A unit faded for occlusion (it loses picks to what stands behind it). */
  const fadedUnit = (i: number): boolean => i < occl.unitFade.length && occl.unitFade[i]! > 0.5;

  // ── Picking ──────────────────────────────────────────────────────────────────────────────
  /** Ray vs axis-aligned box; the entry distance or -1. */
  const rayBox = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ): number => {
    const r = cam.ray;
    const o = r.origin;
    const d = r.dir;
    let tmin = -Infinity;
    let tmax = Infinity;
    const lo = [x0, y0, z0];
    const hi = [x1, y1, z1];
    for (let i = 0; i < 3; i++) {
      const di = d[i]!;
      const oi = o[i]!;
      if (Math.abs(di) < 1e-9) {
        if (oi < lo[i]! || oi > hi[i]!) return -1;
        continue;
      }
      let ta = (lo[i]! - oi) / di;
      let tb = (hi[i]! - oi) / di;
      if (ta > tb) {
        const s = ta;
        ta = tb;
        tb = s;
      }
      if (ta > tmin) tmin = ta;
      if (tb < tmax) tmax = tb;
      if (tmin > tmax) return -1;
    }
    return tmax < 0 ? -1 : tmin;
  };

  /** The tap's candidate targets and a unit's box, reused per tap. */
  const targets = new TapTargets();
  const pickBox: UnitBox = { cx: 0, cz: 0, r: 0, y0: 0, y1: 0 };

  const tileScreen = (x: number, y: number): { px: number; py: number } => {
    const t = model.tile(x, y);
    cam.toScreen(space.wx(x), t ? topOf(t.kind) : 0, space.wz(y), scr);
    return scr;
  };

  const isLegal = (x: number, y: number): boolean => {
    if (!selection) return false;
    for (const p of selection.reach) if (p.x === x && p.y === y) return true;
    for (const p of selection.targets) if (p.x === x && p.y === y) return true;
    return false;
  };

  /** The nearest tile centre to (px, py) among `legalOnly` tiles or all; distance in `best`. */
  const nearestTile = (
    px: number,
    py: number,
    legalOnly: boolean,
  ): { x: number; y: number; d: number } | null => {
    let out: { x: number; y: number; d: number } | null = null;
    for (let y = 0; y < model.h; y++) {
      for (let x = 0; x < model.w; x++) {
        if (legalOnly && !isLegal(x, y)) continue;
        const s = tileScreen(x, y);
        const d = Math.hypot(s.px - px, s.py - py);
        if (!out || d < out.d) out = { x, y, d };
      }
    }
    return out;
  };

  const asPick = (x: number, y: number): Pick => {
    const u = model.unitAt(x, y);
    if (u) return { kind: 'unit', unit: u.id, x: Math.round(u.x), y: Math.round(u.y) };
    return { kind: 'tile', x, y };
  };

  const pick = (px: number, py: number): Pick | null => {
    if (model.w === 0) return null;
    fitCamera();
    if (!cam.rayAt(px, py)) return null;
    let bestT = Infinity;
    let hitUnit: UnitView | null = null;
    // A unit faded for occlusion only wins when no unfaded unit is under the tap.
    let fadedT = Infinity;
    let fadedHit: UnitView | null = null;
    let hx = -1;
    let hy = -1;
    // Units first: their silhouettes stand over the tiles (D-010). Seeing through, none.
    if (see < 0.5) {
      for (let i = 0; i < model.units.length; i++) {
        const u = model.units[i]!;
        if (u.gone || u.alpha < 0.3) continue;
        let t: number;
        if (units.has(u.id) && units.hitBox(u.id, boxMin, boxMax)) {
          // Centred on the unit's tiles and clamped, so a raised sail or staff never swallows
          // the tiles behind it: at most PICK_TALL high and inside its own footprint.
          const cx = space.wx(u.x) + (u.size - 1) / 2;
          const cz = space.wz(u.y) + (u.size - 1) / 2;
          const half = Math.max((boxMax[0]! - boxMin[0]!) / 2, (boxMax[2]! - boxMin[2]!) / 2);
          const r = Math.min(Math.max(0.3, half), 0.42 * u.size);
          const tall = (u.side === 'wright' ? PICK_TALL.wright : PICK_TALL.drowned) * u.size;
          const top = Math.min(Math.max(boxMax[1]!, boxMin[1]! + 0.5), boxMin[1]! + tall);
          t = rayBox(cx - r, boxMin[1]!, cz - r, cx + r, top, cz + r);
        } else {
          const box = u.side === 'wright' ? WRIGHT_BOX : DROWNED_BOX;
          const k = u.size === 2 ? 1.6 : 1;
          const cx = space.wx(u.x) + (u.size - 1) / 2;
          const cz = space.wz(u.y) + (u.size - 1) / 2;
          const r = box.r * k + (u.size - 1) * 0.3;
          const fy = feetAt(u) + u.lift;
          t = rayBox(cx - r, fy, cz - r, cx + r, fy + box.h * k, cz + r);
        }
        if (t < 0) continue;
        if (fadedUnit(i)) {
          if (t < fadedT) {
            fadedT = t;
            fadedHit = u;
          }
        } else if (t < bestT) {
          bestT = t;
          hitUnit = u;
        }
      }
      if (!hitUnit && fadedHit) {
        hitUnit = fadedHit;
        bestT = fadedT;
      }
    }
    // Tiles: each column from the sea (chasms: a lid at land height) to its solid top.
    let tileT = Infinity;
    for (let y = 0; y < model.h; y++) {
      for (let x = 0; x < model.w; x++) {
        const tile = model.tile(x, y)!;
        // A hill or house faded for occlusion is see-through to taps as well.
        const top = solidTop(tile.kind, see >= 0.5 || occl.tileFade[y * model.w + x]! > 0.5);
        const bottom = tile.kind === 'chasm' ? LAND_Y - 0.02 : SEA_Y;
        const wx = space.wx(x);
        const wz = space.wz(y);
        const t = rayBox(wx - 0.5, bottom, wz - 0.5, wx + 0.5, top, wz + 0.5);
        if (t >= 0 && t < tileT) {
          tileT = t;
          hx = x;
          hy = y;
        }
      }
    }
    // A tap inside an occupied tile's top diamond picks the unit standing on that tile, even
    // when another unit's model stands in front of it (critic P1-1): the tile is the truth.
    if (hx >= 0 && see < 0.5) {
      const r = cam.ray;
      const hitY = r.origin[1]! + r.dir[1]! * tileT;
      const top = solidTop(model.tile(hx, hy)!.kind, false);
      const on = model.unitAt(hx, hy);
      if (on && !on.gone && on.alpha >= 0.3 && Math.abs(hitY - top) < 0.02) {
        return { kind: 'unit', unit: on.id, x: Math.round(on.x), y: Math.round(on.y) };
      }
    }
    // With a wright selected, a lit tile wins over any model standing in front of it (critic2
    // C1): the tap was aimed at the tile, and a tall wright must never swallow it. `asPick`
    // still names the unit standing on that tile, if there is one.
    if (hx >= 0 && selection && isLegal(hx, hy)) return asPick(hx, hy);
    // The selected wright's own model never swallows a tap on the inner part of a tile behind
    // it (ux10, critic9 P2: a tap on the tile above Osric hit his model and put him down).
    if (
      hitUnit &&
      selection &&
      hitUnit.id === selection.unit &&
      hx >= 0 &&
      !(
        hx >= Math.round(hitUnit.x) &&
        hx < Math.round(hitUnit.x) + hitUnit.size &&
        hy >= Math.round(hitUnit.y) &&
        hy < Math.round(hitUnit.y) + hitUnit.size
      )
    ) {
      const s = tileScreen(hx, hy);
      const ts = cam.tileSizePx();
      if (diamondDepth(px, py, s.px, s.py, ts.w / 2, ts.h / 2) < BARE_SNAP_DEPTH) {
        return asPick(hx, hy);
      }
    }
    // A unit wins unless a tile column stands clearly in front of it.
    if (hitUnit && bestT <= tileT + 0.35) {
      return {
        kind: 'unit',
        unit: hitUnit.id,
        x: Math.round(hitUnit.x),
        y: Math.round(hitUnit.y),
      };
    }
    // A bare tile under a unit is that unit.
    if (hx >= 0 && see < 0.5) {
      const on = model.unitAt(hx, hy);
      if (on && !on.gone && on.alpha >= 0.3) return asPick(hx, hy);
    }
    // Forgiving (tap4): a bare tile, the sea or nothing under the finger, but a lit tile or a
    // unit's body within a thumb's reach: that was what the tap meant.
    const ts = cam.tileSizePx();
    const thw = ts.w / 2;
    const thh = ts.h / 2;
    targets.clear();
    if (selection) {
      for (let y = 0; y < model.h; y++) {
        for (let x = 0; x < model.w; x++) {
          if (!isLegal(x, y)) continue;
          const s = tileScreen(x, y);
          targets.diamond(y * model.w + x, 2, s.px, s.py, thw, thh);
        }
      }
    }
    let deep = false;
    if (hx >= 0) {
      const s = tileScreen(hx, hy);
      deep = diamondDepth(px, py, s.px, s.py, thw, thh) < BARE_SNAP_DEPTH;
    }
    if (see < 0.5) {
      const u = cam.unitsPerPx;
      for (let i = 0; i < model.units.length; i++) {
        const v = model.units[i]!;
        if (v.gone || v.alpha < 0.3 || !unitBox(v, pickBox)) continue;
        // Well inside a bare tile, the selected wright's own body never takes the tap (ux10).
        if (deep && selection && v.id === selection.unit) continue;
        cam.toScreen(pickBox.cx, pickBox.y0, pickBox.cz, scr);
        const fx = scr.px;
        const fy = scr.py;
        cam.toScreen(pickBox.cx, pickBox.y1, pickBox.cz, scr);
        const half = (pickBox.r * 1.2) / u;
        targets.rect(-(i + 1), fadedUnit(i) ? 0 : 1, fx - half, scr.py, fx + half, fy);
      }
    }
    const k = targets.best(px, py, SNAP_RADIUS, !deep);
    if (k >= 0) {
      const id = targets.id[k]!;
      if (id >= 0) return asPick(id % model.w, Math.floor(id / model.w));
      const v = model.units[-id - 1]!;
      return { kind: 'unit', unit: v.id, x: Math.round(v.x), y: Math.round(v.y) };
    }
    if (hx >= 0) return asPick(hx, hy);
    // Missed the board: the nearest tile centre if the tap was close.
    const n = selection ? nearestTile(px, py, true) : null;
    if (n && n.d < NEAREST_PX) return asPick(n.x, n.y);
    const any = nearestTile(px, py, false);
    if (any && any.d < NEAREST_PX) return asPick(any.x, any.y);
    return null;
  };

  // ── Drawing ──────────────────────────────────────────────────────────────────────────────
  /** Unit glow lights (Wren's rod: charge; Hesper's lantern: rime; a fed Siphon: charge). */
  const unitLights: PointLight[] = [];
  for (let i = 0; i < MAX_UNIT_LIGHTS; i++) {
    unitLights.push({ position: new Float32Array(3), color: new Float32Array(3), radius: 2.2 });
  }
  const glowAt = [0, 0, 0];
  /** Ids the models hold that the view no longer has (reused scratch). */
  const stale: string[] = [];

  /** Models follow the view: add the new, drop the removed, refresh status. */
  const syncModels = (full: boolean): void => {
    stale.length = 0;
    for (const id of modelIds.keys()) if (!model.unitById(id)) stale.push(id);
    for (const id of stale) {
      units.remove(id);
      modelIds.delete(id);
    }
    for (const u of model.units) {
      const kind = unitKindOf(u.def);
      if (!kind) continue;
      // A boss changing phase (the Maelstrom becomes the Engine) changes its model too.
      if (!units.has(u.id) || modelIds.get(u.id) !== kind) {
        units.add(u.id, kind);
        modelIds.set(u.id, kind);
        units.place(
          u.id,
          space.wx(u.x) + (u.size - 1) / 2,
          feetAt(u),
          space.wz(u.y) + (u.size - 1) / 2,
          u.facing + Math.PI / 2,
        );
      } else if (full) units.revive(u.id);
      units.setStatus(u.id, {
        frozen: u.frozen,
        mired: u.mired,
        charge: u.charge,
        wounded: u.hp * 2 <= u.maxHp,
      });
      if (!full) continue;
      units.setMarching(u.id, false);
      u.marching = false;
      u.shown = u.pose;
    }
  };
  /** The model kind each unit id holds. */
  const modelIds = new Map<string, ModelKind>();

  /** Per frame: place every model where playback has its view, pose it, light it. */
  const driveUnits = (dt: number): void => {
    for (let i = 0; i < model.units.length; i++) {
      const u = model.units[i]!;
      if (!units.has(u.id)) continue;
      if (u.gone && u.pose !== 'die') {
        units.place(u.id, 0, SEA_Y - 4, 0);
        continue;
      }
      const cx = space.wx(u.x) + (u.size - 1) / 2;
      const cz = space.wz(u.y) + (u.size - 1) / 2;
      // The Anchor faces along its throw, so one anchor sits on each lane (units2 ask 3).
      const it = u.intent;
      if (it && it.kind === 'line' && it.drag && !u.frozen) {
        u.facing = Math.atan2(-DIR_Y[it.dir], DIR_X[it.dir]);
      }
      units.place(u.id, cx, feetAt(u) + u.lift, cz, u.facing + Math.PI / 2);
      const marching = u.pose === 'move';
      if (marching !== u.marching) {
        u.marching = marching;
        units.setMarching(u.id, marching);
      }
      if (u.pose !== u.shown) {
        if (u.pose === 'hit') units.play(u.id, 'hit');
        else if (u.pose === 'die') units.play(u.id, 'die');
        else if (u.pose === 'act') units.play(u.id, 'act');
        u.shown = u.pose;
      }
    }
    units.update(dt);
  };

  const lightUnits = (): void => {
    let n = 0;
    for (let i = 0; i < model.units.length && n < MAX_UNIT_LIGHTS; i++) {
      const u = model.units[i]!;
      if (u.gone || !units.has(u.id)) continue;
      const k = units.glowPoint(u.id, glowAt);
      if (k <= 0.01) continue;
      const l = unitLights[n++]!;
      const p = l.position as Float32Array;
      p[0] = glowAt[0]!;
      p[1] = glowAt[1]! + 0.15;
      p[2] = glowAt[2]!;
      const c = u.def === 'hesper' ? RIME_LIGHT : CHARGE_LIGHT;
      const col = l.color as Float32Array;
      col[0] = c[0]! * k;
      col[1] = c[1]! * k;
      col[2] = c[2]! * k;
      lights.points.push(l);
    }
  };

  /** Units whose kind has no model yet draw as stand-ins; all units ghost while seeing through. */
  const drawUnits = (): void => {
    const ghost = see;
    for (let i = 0; i < model.units.length; i++) {
      const u = model.units[i]!;
      if (u.gone) continue;
      if (see < 0.5 && units.has(u.id)) continue;
      const cx = space.wx(u.x) + (u.size - 1) / 2;
      const cz = space.wz(u.y) + (u.size - 1) / 2;
      const occ = i < occl.unitFade.length ? occl.unitFade[i]! * 0.88 : 0;
      drawUnit(drawer, assets, u, cx, feetAt(u) + u.lift, cz, Math.max(ghost, occ), time);
    }
  };

  const drawFlashes = (): void => {
    for (let y = 0; y < model.h; y++) {
      for (let x = 0; x < model.w; x++) {
        const t = model.tiles[y * model.w + x]!;
        if (t.flash <= 0.001) continue;
        FLASH_FILL[0] = t.flashColor[0]!;
        FLASH_FILL[1] = t.flashColor[1]!;
        FLASH_FILL[2] = t.flashColor[2]!;
        FLASH_FILL[3] = 0.6;
        drawer.mesh(
          assets.quad,
          assets.mark,
          space.wx(x),
          topOf(t.kind) + 0.02,
          space.wz(y),
          0.96,
          1,
          0.96,
          0,
          FLASH_FILL,
          t.flash,
          t.flash * 0.8,
          false,
        );
      }
    }
  };

  const layer: BoardView = {
    core,
    renderCore: core,
    camera: {
      get zoom() {
        return cam.targetZoom;
      },
      focus(tile, zoom = 1.5) {
        if (!tile) {
          aimTile = null;
          cam.resetView();
          return;
        }
        aimTile = { x: tile.x, y: tile.y };
        aimZoom = zoom;
        aim();
        // Again once the HUD has laid out the new selection's panel.
        aimAgain = 2;
      },
      panBy(dx, dy) {
        aimTile = null;
        fitCamera();
        cam.panBy(dx, dy);
      },
      zoomAt(px, py, factor) {
        aimTile = null;
        fitCamera();
        cam.zoomAt(px, py, factor);
      },
    },

    tileTop(x: number, y: number): number {
      const t = model.tile(Math.round(x), Math.round(y));
      return t ? topOf(t.kind) : SEA_Y;
    },
    get busy() {
      return playback.busy;
    },

    sync(state: GameState): void {
      playback.cancel();
      const b = state.battle;
      if (b) resize(b.width, b.height);
      model.sync(b);
      syncModels(true);
      // The preview was of the old state.
      overlays.diff.setState(state);
      overlays.resetPreview();
      overlays.setPreview(null);
      health.setPreview(null, model.units);
      keepTouched(null);
    },

    play(events: readonly GameEvent[], state: GameState): number {
      const secs = playback.play(events, state);
      syncModels(false);
      overlays.diff.setState(state);
      overlays.resetPreview();
      for (const e of events) {
        if (e.type !== 'cast' && e.type !== 'attack') continue;
        if (!units.has(e.unit)) continue;
        const u = model.unitById(e.unit);
        const to = e.type === 'cast' ? e.target : e.tiles[0];
        if (u && to) {
          const dx = to.x - u.x;
          const dy = to.y - u.y;
          if (dx !== 0 || dy !== 0) u.facing = Math.atan2(-dy, dx);
        }
        units.play(e.unit, 'act');
      }
      return secs;
    },

    update(dt: number): void {
      time += dt;
      playback.update(dt);
      driveUnits(dt);
      if (aimAgain > 0 && --aimAgain === 0 && aimTile) aim();
      cam.update(dt);
      const k = 1 - Math.exp(-14 * dt);
      see += (seeTo - see) * k;
      if (Math.abs(see - seeTo) < 1e-3) see = seeTo;
      // Occlusion: fade what stands in front of a unit or a threatened tile (critic P1-6).
      if (model.w > 0) {
        occl.enabled = seeTo === 0;
        occl.update(dt, cam.currentPitch, unitBox, overlays.cueTiles);
        // Model units ghost by the same fade (units3's `setFade`, which eases to it); solid
        // again when occlusion is off. Units with no model are skipped by `setFade` itself.
        const on = occl.enabled;
        for (let i = 0; i < model.units.length; i++) {
          const u = model.units[i]!;
          const f = on && i < occl.unitFade.length ? occl.unitFade[i]! : 0;
          units.setFade(u.id, 1 - f * (1 - UNIT_FADE_ALPHA));
        }
      }
    },

    render(frame: Frame, _alpha: number): void {
      fitCamera();
      frame.clearColor.r = CLEAR[0];
      frame.clearColor.g = CLEAR[1];
      frame.clearColor.b = CLEAR[2];
      lights.points.length = 0;
      frame.lights = lights;
      drawer.frame = frame;
      if (model.w > 0) {
        terrain.previewHits = overlays.previewHouses;
        terrain.draw(drawer, time, see);
        for (let i = 0; i < terrain.lampCount; i++) lights.points.push(terrain.lamps[i]!);
        drawFlashes();
        // The marks sit on their own light layer, so the house lamps (layer 1) skip them.
        drawer.layers = MARK_LAYER;
        overlays.draw(drawer, time);
        drawer.layers = 1;
        drawUnits();
        lightUnits();
        if (see < 0.5) units.render(frame);
        health.frame(model.units, plateRect, see >= 0.5);
      }
      drawer.frame = null;
    },

    pick,

    select(sel): void {
      const moved = sel !== selection;
      selection = sel;
      overlays.sel = sel;
      // A unit the armed ability can target never fades for occlusion (units4).
      occl.keepTiles = sel && sel.targets.length > 0 ? sel.targets : null;
      // The picked wright never fades either (polish7): the one acting is never a ghost.
      occl.keepSelf = sel ? sel.unit : null;
      if (moved && aimTile) {
        aim();
        aimAgain = 2;
      }
    },

    hover(tile): void {
      overlays.hoverTile = tile;
    },

    tapFlash(tile, kind): void {
      overlays.tapFlash(tile.x, tile.y, kind);
    },

    showPreview(preview: Preview | null): void {
      overlays.setPreview(preview);
      health.setPreview(preview, model.units);
      keepTouched(preview);
    },

    setSeeThrough(on: boolean): void {
      seeTo = on ? 1 : 0;
    },

    highlight(tiles, unit): void {
      overlays.cueTiles = tiles && tiles.length > 0 ? tiles.map((t) => ({ x: t.x, y: t.y })) : null;
      overlays.cueUnit = unit;
    },

    toScreen(x: number, y: number, height = 0): { px: number; py: number } {
      fitCamera();
      const t = model.tile(Math.round(x), Math.round(y));
      const out = { px: 0, py: 0 };
      cam.toScreen(space.wx(x), (t ? topOf(t.kind) : 0) + height, space.wz(y), out);
      return out;
    },

    setZoom(z: number, focus?: Coord): void {
      if (focus) {
        const t = model.tile(focus.x, focus.y);
        cam.setZoom(z, space.wx(focus.x), space.wz(focus.y), t ? standOf(t.kind) + 0.4 : 0);
      } else cam.setZoom(z);
    },

    panBy(dx: number, dy: number): void {
      fitCamera();
      cam.panBy(dx, dy);
    },

    resetView(): void {
      cam.resetView();
    },

    zoom() {
      return { current: cam.zoom, target: cam.targetZoom };
    },

    tileSizePx() {
      fitCamera();
      const t = cam.tileSizePx();
      return { w: t.w, h: t.h };
    },

    dispose(): void {
      offResize();
      offMotion();
      health.dispose();
      playback.cancel();
      units.destroy();
      terrain.destroy();
      assets.destroy();
      ctx.setCamera(prevCamera);
      ctx.post.set(prevPost);
      ctx.post.setQuality({ aoSamples: prevAoSamples });
      renderer.setResolution({ scale: prevScale });
      renderer.core = prevCore;
      core.destroy();
    },
  };
  return layer;
}
