/**
 * The render layer (C11 RenderLayer): the night diorama, its camera, picking, telegraphs,
 * preview drawing and event playback. `createRender(ctx)` builds it; the battle scene drives it.
 *
 * C11 as amended by D-021: `core` is the RenderCore, `camera` is the BoardCameraControl battle
 * drives (focus, panBy, zoomAt), and `tileTop` gives fx the height of a tile's top. Dev and
 * measure extras: `setZoom`, `panBy`, `resetView`, `tileSizePx`. See docs/archive/workstreams/board.md.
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
import { HEROES, isHero } from '../content/registry';
import { onReducedMotion, prefersReducedMotion } from '../game/a11y';
import type { SwCtx } from '../game/engine';
import { LOOK } from '../game/look';
import { onResize, safeInsets } from '../game/mobile';
import type { BoardCameraControl, Pick, RenderLayer } from '../game/view';
import { bonusLive } from '../rules/bonus';
import type { Coord, GameEvent, GameState, Preview, UnitId } from '../rules/types';
import { boardRoom, HERO_PANEL_ROOM, hudKeepouts } from '../ui/layout';
import { createAssets } from './assets';
import { boardQuery } from './board-query';
import { BoardCamera } from './camera';
import { HEX, lin, lin3 } from './colors';
import { Drawer } from './draw';
import { Floaters } from './floaters';
import { EDGE_X, fitFrame, PITCH_MAX, SKIRT } from './frame';
import { HealthPips } from './health';
import { HintPin, PIN_H, PIN_W } from './hint-pin';
import { type ImpactTarget, impact } from './impact';
import { DIR_X, DIR_Y } from './intents';
import { BoardSpace, LAND_Y, SEA_Y, solidTop, standOf, topOf } from './layout';
import { BoardModel, type UnitView } from './model';
import { crowdScale, nudgeX, nudgeZ, stepNudges } from './nudge';
import { Occlusion, previewTouched, UNIT_FADE_ALPHA, type UnitBox } from './occlusion';
import { MARK_LAYER, Overlays } from './overlays';
import { BoardBadges } from './overlays-dom';
import { Playback } from './playback';
import { drawUnit } from './stand-ins';
import { BARE_SNAP_DEPTH, diamondDepth, SNAP_RADIUS, TapTargets } from './tap';
import { Terrain } from './terrain';
import { createUnitModels, type ModelKind, type UnitModels, unitKindOf } from './units';

export { groupEvents, TIMING } from './playback';

/** bossfeel15: how far a boss's fall pushes the camera in (times the zoom it left). */
const PUSH_SCALE = 1.14;

/** What the battle lane can drive beyond C11 (D-012). */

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

/**
 * The battle's post (Stormlit, game/look.ts): bloom for the actors' glows and the lamps, ACES,
 * a soft storm-slate vignette and the look's grade.
 */
export function boardPost(): Partial<PostSettings> {
  const p = LOOK.post;
  return {
    bloom: {
      enabled: true,
      intensity: p.bloom,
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
      intensity: p.vignette,
      radius: 0.7,
      softness: 0.7,
      color: p.vignetteColor,
    } as PostSettings['vignette'],
    grade: {
      enabled: true,
      tonemap: 'aces',
      exposure: p.exposure,
      saturation: p.saturation,
      contrast: p.contrast,
      lift: p.lift,
      gamma: p.gamma,
      gain: p.gain,
    } as PostSettings['grade'],
  };
}

/** Pick boxes: (half width, height) of a unit's silhouette in world units. */
const WRIGHT_BOX = { r: 0.3, h: 1.15 };
const DROWNED_BOX = { r: 0.42, h: 0.6 };
/** Off the board, a tap this close (CSS px) to a tile centre still picks it. */
const NEAREST_PX = 44;
/**
 * Phone portrait's steepest pitch. Tap4 had 68° to turn the tall screen's spare height into
 * taller tiles, but from that high the wrights and the Drowned read as discs: a Drowned stood
 * ~12 px tall at 390×844 (cold critic, frame8). 58° keeps a tile ~44 px tall at 390 with the
 * crop below and stands every unit about 1.4× as tall per tile on screen (cos 58° / cos 68°).
 * integrate12: 62°. The banner no longer keeps ~76 px of sky over the board (it sits on the help
 * line), and the owner asked for a board that fills more of the screen: tiles ~48 px tall at 390
 * (44 before), units still ~1.25× their tap4 height.
 */
const PORTRAIT_PITCH_MAX = (62 * Math.PI) / 180;
/**
 * camera17 (D-030d): phone portrait shows the whole board at one fixed frame per battle; nothing
 * pans unless the player pinches or drags. PORTRAIT_EDGE_X is the side tips' margin.
 *
 * frame18: the whole 8×8 at 390 px gave ~48 px tiles in the top ~55% of the phone. The board now
 * spans the screen's full width (the safe area, not the HUD's padded free rect) and its two side
 * tips may run past the screen's sides until each side corner tile's centre sits a quarter tile
 * in (PORTRAIT_CORNER_IN): a unit there stays whole, only an empty tip's point is lost, and the
 * edge chevron (D-031) marks a lit tip. 390 → ~52 px tiles, 360 → ~48, 430 → ~56 (the cap).
 * flow23 (panel23 #8): a cropped tip hid spawn marks and move tiles (battle 3 at 390x844), so the
 * corner tile's centre now sits half a tile in: its point touches the screen's side and every
 * tile is whole. 390 → ~48.75 px tiles, 375 → ~47, 430 → ~54; no chevron at the start.
 * The frame then sits centred between the help line and the card lane (no more dead storm
 * under it); the fit's pitch stays at PORTRAIT_PITCH_MAX so units keep their height.
 */
const PORTRAIT_EDGE_X = 2;
/** frame18: the side corner tile's centre stays this many tiles inside the screen's side. */
const PORTRAIT_CORNER_IN = 0.5;
/**
 * Frame8: phone landscape keeps the island's whole cliff on screen (world units under the land,
 * down to the column bottoms in the sea, terrain.ts BASE_Y): with a sliver of it the island ran
 * off the screen's bottom.
 */
const LANDSCAPE_SKIRT = 1.3;
/** Most a unit's pick box rises above its feet, world units (per tile of size). */
const PICK_TALL = { wright: 1.0, drowned: 0.8 };
/** fix29b: a body's footprint corners, and the headroom over its top a tap still counts, CSS px. */
const CORNERS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
const BODY_HEADROOM_PX = 6;
const boxMin = [0, 0, 0];
const boxMax = [0, 0, 0];

/** Stormlit lighting: a cool teal storm fill and a warm low lantern key. */
const AMBIENT = lin3(LOOK.light.ambient, LOOK.light.ambientK);
const MOON = lin3(LOOK.light.key, LOOK.light.keyK);
const CLEAR = lin(LOOK.clear);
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
    // Juice (juice lane): numbers stay, hop/bob/hit-stop/shake/sweeps go.
    if (juiceRef) {
      juiceRef.juice.reduced = reduced;
      juiceRef.playback.reduced = reduced;
      impact.reduced = reduced;
    }
    terrain.motion = reduced ? 0 : 1;
    if (overlaysRef) overlaysRef.motion = reduced ? 0 : 1;
  };
  let overlaysRef: Overlays | null = null;
  let juiceRef: { juice: Floaters; playback: Playback } | null = null;
  setMotion(prefersReducedMotion());
  const offMotion = onReducedMotion(setMotion);
  const units: UnitModels = createUnitModels(renderer);
  const board = boardQuery(model);
  const overlays = new Overlays(assets, model, space, board);
  overlays.motion = terrain.motion;
  overlaysRef = overlays;
  // The Anchor's chain leaves its model's anchor ring on the lane's side (units2 ask 2).
  overlays.chainFrom = (id, dx, dz, out) => units.chainPointToward(id, dx, dz, out);
  overlays.fadeOf = (id) => units.fadeOf(id);
  const playback = new Playback(model, impact);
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
  let mustKey = '';
  /** A new battle: the next `frameUnits` starts from the base fit (pan home) once. */
  let rehome = true;
  /** A new map (its size, houses or spawn zone): frame it from the base fit once. */
  const newBoard = (b: NonNullable<GameState['battle']>): void => {
    let key = `${b.width}x${b.height}`;
    for (const c of b.spawnZone) key += `,${c.x}.${c.y}`;
    for (let i = 0; i < b.tiles.length; i++) if (b.tiles[i]!.kind === 'house') key += `;${i}`;
    if (key === mustKey) return;
    mustKey = key;
    rehome = true;
  };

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
  const fitBounds = { x: 0, y: 0, width: 0, height: 0 };
  /** Phone landscape: px kept under the board's near corner (room for its cliff) with no bottom inset. */
  const LAND_BOTTOM = 8;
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
        // Critic5 #4: the near corner stays clear of the screen's bottom edge, as the HUD's
        // bottom blocks do (layout.ts BOTTOM_M), unless a home-indicator inset already does.
        fitBounds.x = safeRect.x;
        fitBounds.y = safeRect.y;
        fitBounds.width = safeRect.width;
        fitBounds.height = Math.max(0, safeRect.height - (inset.bottom > 0 ? 0 : LAND_BOTTOM));
        const fr = fitFrame(fitBounds, keep, space.w, space.h, 4, LANDSCAPE_SKIRT).rect;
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
      cam.topBand = 0;
      cam.pitchMax = PITCH_MAX;
      cam.edgeX = EDGE_X;
      cam.cornerIn = Number.NaN;
      cam.skirt = LANDSCAPE_SKIRT;
      cam.alignBottom = false;
      cam.alignTop = Number.NaN;
      cam.reserveBottom = 0;
      cam.fit(cw, ch, fitRect);
      boardRoom.below = 0;
      budget(ff);
      return;
    }
    snugKey = -1;
    plateRect = fitRect;
    const f = ctx.ui.layout.freeRect;
    // A free rect too small to hold a board (layout not resolved yet) means the whole canvas.
    const useFree = f.width >= 120 && f.height >= 120;
    const x0 = Math.max(useFree ? f.x : 0, inset.left);
    const y0 = Math.max(useFree ? f.y : 0, inset.top);
    const x1 = Math.min(useFree ? f.x + f.width : cw, cw - inset.right);
    const y1 = Math.min(useFree ? f.y + f.height : ch, ch - inset.bottom);
    const portrait = ff === 'phone-portrait';
    // frame18: portrait's sides are the screen's own edges (no rails): the board takes the whole
    // safe width, not the HUD's padded free rect.
    fitRect.x = portrait ? inset.left : x0;
    fitRect.y = y0;
    fitRect.width = Math.max(0, portrait ? cw - inset.left - inset.right : x1 - x0);
    fitRect.height = Math.max(0, y1 - y0);
    // The HUD's step banners (TELEGRAPH, the Drowned act) used to hang from the portrait free
    // rect's top, and the board's land kept a banner's height (~76 px) of sky under them.
    // integrate12: portrait lays the banner over the help line under the board instead (hud.ts
    // placeFloats), as the rails' top band does, so the land may rise into that sky.
    const band = 0;
    cam.topBand = useFree ? Math.max(0, f.y + band - y0) : 0;
    cam.pitchMax = portrait ? PORTRAIT_PITCH_MAX : PITCH_MAX;
    // camera17 (D-030d): one frame per battle. frame18: the side tips may crop to a quarter tile
    // short of the corner tiles' centres (flow23: half a tile, no crop), and the frame centres in the free rect's height.
    cam.edgeX = portrait ? PORTRAIT_EDGE_X : EDGE_X;
    cam.cornerIn = portrait ? PORTRAIT_CORNER_IN : Number.NaN;
    cam.skirt = SKIRT;
    cam.alignBottom = false;
    cam.alignTop = Number.NaN;
    // boardspace: the hero panel's room under the board, from the spare height only.
    cam.reserveBottom = portrait ? HERO_PANEL_ROOM : 0;
    cam.fit(cw, ch, fitRect);
    boardRoom.below = cam.reserved;
    budget(ff);
  };

  // D-030c: no aim zoom. A select, an armed ability or Move never re-zooms or pans the board:
  // a tile stays where the player saw it between the pick and the tap that confirms it (the
  // aim zoom of board5/tap4 slid tiles under the finger and clipped the board's edge). The view
  // moves only for the player's own pinch or drag, and a tap on the sea gives the whole board
  // back.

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
    out.cx = space.wx(u.x) + (u.size - 1) / 2 + nudgeX(u.nudge);
    out.cz = space.wz(u.y) + (u.size - 1) / 2 + nudgeZ(u.nudge);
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
  const health = new HealthPips(ctx.ui.layers.layout, (u, out) => {
    if (!unitBox(u, headBox)) return false;
    cam.toScreen(headBox.cx, headBox.y1, headBox.cz, out);
    return true;
  });
  health.quiet = true;

  // hero30: the Hint's end tile wears a pin over the plates and tags (hint-pin.ts).
  const hintPin = new HintPin(ctx.ui.layers.layout);
  const pinAt = { px: 0, py: 0 };
  /** The tile the pin points at while it shows (a tap on the pin is a tap on it). */
  let pinTile: { x: number; y: number } | null = null;
  /** hint32: the hinted tile's four corners on screen (x, y pairs), and the pin-and-tile box. */
  const hintQuad = new Float64Array(8);
  const hintBox = { x: 0, y: 0, w: 0, h: 0 };
  /**
   * polish31 (panel23g-a/b: upright and in landscape the tip sat over a head or 50 px above its
   * tile, and a tap at the tip landed a tile off): the pin's tip touches the centre of the hinted
   * tile's top, where a unit's feet stand, so it points at that tile in every orientation.
   */
  const placeHintPin = (hide: boolean): void => {
    const h = overlays.hint;
    const end = h ? (h.move ?? h.target) : null;
    const t = end ? model.tile(end.x, end.y) : null;
    const who = h ? model.unitById(h.unit) : null;
    if (hide || !h || !end || !t || !who || who.gone) {
      hintPin.hide();
      pinTile = null;
      return;
    }
    const top = standOf(t.kind);
    // hint32: the tile's own diamond on screen (its top face), and the box that holds it and
    // the pin: what a tap must reach, and what plates and chips keep off.
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < 4; i++) {
      // Round the tile in order: (+,+), (+,−), (−,−), (−,+).
      const dx = i < 2 ? 0.5 : -0.5;
      const dz = i === 0 || i === 3 ? 0.5 : -0.5;
      cam.toScreen(space.wx(end.x) + dx, top, space.wz(end.y) + dz, pinAt);
      hintQuad[i * 2] = pinAt.px;
      hintQuad[i * 2 + 1] = pinAt.py;
      x0 = Math.min(x0, pinAt.px);
      x1 = Math.max(x1, pinAt.px);
      y0 = Math.min(y0, pinAt.py);
      y1 = Math.max(y1, pinAt.py);
    }
    cam.toScreen(space.wx(end.x), top, space.wz(end.y), pinAt);
    hintPin.show(pinAt.px, pinAt.py);
    pinTile = { x: end.x, y: end.y };
    x0 = Math.min(x0, pinAt.px - PIN_W / 2);
    x1 = Math.max(x1, pinAt.px + PIN_W / 2);
    y0 = Math.min(y0, pinAt.py - PIN_H - 5);
    hintBox.x = x0;
    hintBox.y = y0;
    hintBox.w = x1 - x0;
    hintBox.h = y1 - y0;
  };
  /**
   * hint32 (panel23h-a #4: on the crowded boss board ten taps under the pin aimed the beetle
   * beside it; only the tile's far corner moved the hero): is screen (px, py) on the Hint's pin
   * or inside its tile's diamond? A tap there means the hinted tile, whatever body, plate or
   * chip lies over it.
   */
  const onHint = (px: number, py: number): boolean => {
    if (!pinTile) return false;
    if (hintPin.hits(px, py)) return true;
    // Inside a convex quad: the same side of all four edges.
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const ax = hintQuad[i * 2]!;
      const ay = hintQuad[i * 2 + 1]!;
      const bx = hintQuad[((i + 1) % 4) * 2]!;
      const by = hintQuad[((i + 1) % 4) * 2 + 1]!;
      const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (cross === 0) continue;
      const sg = cross > 0 ? 1 : -1;
      if (sign === 0) sign = sg;
      else if (sg !== sign) return false;
    }
    return true;
  };

  // Juice (juice lane): damage numbers, callouts and turn ribbons, over the plates.
  const juice = new Floaters(ctx.ui.layers.layout, (x, y, h, out) => {
    if (model.w <= 0) return false;
    const t = model.tile(Math.round(x), Math.round(y));
    cam.toScreen(space.wx(x), (t ? topOf(t.kind) : 0) + h, space.wz(y), out);
    return true;
  });
  playback.juice = juice;
  playback.board = board;
  juice.reduced = prefersReducedMotion();
  playback.reduced = juice.reduced;
  juiceRef = { juice, playback };
  impact.reduced = juice.reduced;

  // impact7: the impact core's hands on this board (camera kick, unit flash and squash).
  const kickA = { px: 0, py: 0 };
  const kickB = { px: 0, py: 0 };
  const impactTarget: ImpactTarget = {
    screenDir(dx, dy, out) {
      const c = model.w / 2;
      cam.toScreen(space.wx(c), 0, space.wz(c), kickA);
      cam.toScreen(space.wx(c + dx), 0, space.wz(c + dy), kickB);
      const x = kickB.px - kickA.px;
      const y = kickB.py - kickA.py;
      const l = Math.hypot(x, y) || 1;
      out.x = x / l;
      out.y = y / l;
    },
    kick: (dx, dy, px, ms) => cam.kick(dx, dy, px, ms),
    push(x, y, ms) {
      const t = model.tile(Math.round(x), Math.round(y));
      cam.push(PUSH_SCALE, space.wx(x), space.wz(y), t ? standOf(t.kind) + 0.4 : 0, ms / 1000);
    },
    flash(id, rgb, k, ms) {
      if (units.has(id)) units.flash(id, rgb, k, ms);
    },
    squash(id) {
      if (units.has(id)) units.squash(id);
    },
  };
  impact.bind(impactTarget);

  // D-032 (lane help): threat diamonds and outcome badges, crisp DOM over the board.
  const boardBadges = new BoardBadges(ctx.ui.layers.layout);
  const badgeAt = { px: 0, py: 0 };
  const badgeProject = (
    x: number,
    y: number,
    h: number,
    ox: number,
    oz: number,
  ): { px: number; py: number } => {
    // A badge may ride a moving unit (the done check): its tile is the nearest one.
    const t = model.tile(Math.round(x), Math.round(y));
    cam.toScreen(space.wx(x) + ox, (t ? topOf(t.kind) : 0) + h, space.wz(y) + oz, badgeAt);
    return badgeAt;
  };
  /**
   * Integrate refine3: the screen centre of each threat diamond this frame, so a neighbour's plate
   * under one drops its name tag (sea-wall: a diamond sat on Osric's name).
   */
  const diamondXY: number[] = [];
  /**
   * Polish5 (critic4 #4): every standing unit's screen box this frame (x, y, w, h per unit, in
   * `model.units` order; w 0 for none). Chips, floor words and name tags keep off these, so no
   * overlay ever covers a unit.
   */
  const bodyXY: number[] = [];
  const bodyPt = { px: 0, py: 0 };
  const bodyBoxes = (): readonly number[] => {
    bodyXY.length = 0;
    for (let i = 0; i < model.units.length; i++) {
      const u = model.units[i]!;
      if (u.gone || u.alpha <= 0.5 || !unitBox(u, headBox)) {
        bodyXY.push(0, 0, 0, 0);
        continue;
      }
      const r = headBox.r;
      cam.toScreen(headBox.cx, headBox.y1, headBox.cz, bodyPt);
      const top = bodyPt.py;
      cam.toScreen(headBox.cx + r, headBox.y0, headBox.cz + r, bodyPt);
      const ya = bodyPt.py;
      const xa = bodyPt.px;
      cam.toScreen(headBox.cx - r, headBox.y0, headBox.cz - r, bodyPt);
      const yb = bodyPt.py;
      const xb = bodyPt.px;
      cam.toScreen(headBox.cx + r, headBox.y0, headBox.cz - r, bodyPt);
      const xc = bodyPt.px;
      cam.toScreen(headBox.cx - r, headBox.y0, headBox.cz + r, bodyPt);
      const xd = bodyPt.px;
      const x0 = Math.min(xa, xb, xc, xd);
      const x1 = Math.max(xa, xb, xc, xd);
      const bottom = Math.max(ya, yb, bodyPt.py);
      bodyXY.push(x0, top, x1 - x0, Math.max(0, bottom - top));
    }
    return bodyXY;
  };
  const diamondBoxes = (): readonly number[] => {
    diamondXY.length = 0;
    for (const b of overlays.badgesOut) {
      if (b.kind !== 'threat') continue;
      const p = badgeProject(b.x, b.y, b.lift ?? 0.05, b.ox ?? 0, b.oz ?? 0);
      diamondXY.push(p.px, p.py);
    }
    return diamondXY;
  };
  /** D-032: wrights that have done everything this turn show a touch dimmer. */
  let spent: ReadonlySet<string> = new Set();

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

  /**
   * fix29b (panel23e-a F9: a tap on a beetle's body read "only goes straight"): a unit's body on
   * screen, the whole projected box (its four footprint corners and its top), plus a little
   * headroom. The forgiving pick used a box narrower than the model (its footprint's half-width
   * unprojected), so a tap on the shell's side or top fell through to the tile behind it.
   */
  const bodyRect = (u: UnitView, out: { x0: number; y0: number; x1: number; y1: number }) => {
    if (!unitBox(u, pickBox)) return false;
    const { cx, cz, r, y0, y1 } = pickBox;
    let x0 = Infinity;
    let x1 = -Infinity;
    let bottom = -Infinity;
    for (const [dx, dz] of CORNERS) {
      cam.toScreen(cx + dx * r, y0, cz + dz * r, scr);
      if (scr.px < x0) x0 = scr.px;
      if (scr.px > x1) x1 = scr.px;
      if (scr.py > bottom) bottom = scr.py;
    }
    cam.toScreen(cx, y1, cz, scr);
    out.x0 = x0;
    out.x1 = x1;
    out.y0 = scr.py - BODY_HEADROOM_PX;
    out.y1 = bottom;
    return true;
  };
  const bodyR = { x0: 0, y0: 0, x1: 0, y1: 0 };

  const pick = (px: number, py: number): Pick | null => {
    if (model.w === 0) return null;
    fitCamera();
    // polish31: a tap on the Hint's pin is a tap on the tile it points at.
    // hint32: so is a tap inside that tile's diamond, even under a body standing in front.
    if (pinTile && onHint(px, py) && model.tile(pinTile.x, pinTile.y)) {
      return asPick(pinTile.x, pinTile.y);
    }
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
          const cx = space.wx(u.x) + (u.size - 1) / 2 + nudgeX(u.nudge);
          const cz = space.wz(u.y) + (u.size - 1) / 2 + nudgeZ(u.nudge);
          const half = Math.max((boxMax[0]! - boxMin[0]!) / 2, (boxMax[2]! - boxMin[2]!) / 2);
          const r = Math.min(Math.max(0.3, half), 0.42 * u.size);
          const tall = (u.side === 'wright' ? PICK_TALL.wright : PICK_TALL.drowned) * u.size;
          const top = Math.min(Math.max(boxMax[1]!, boxMin[1]! + 0.5), boxMin[1]! + tall);
          t = rayBox(cx - r, boxMin[1]!, cz - r, cx + r, top, cz + r);
        } else {
          const box = u.side === 'wright' ? WRIGHT_BOX : DROWNED_BOX;
          const k = u.size === 2 ? 1.6 : 1;
          const cx = space.wx(u.x) + (u.size - 1) / 2 + nudgeX(u.nudge);
          const cz = space.wz(u.y) + (u.size - 1) / 2 + nudgeZ(u.nudge);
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
    // The nearest lit tile whose top the ray crosses, even behind a rock, hill or house in front
    // of it (launch1: the-cut's deploy put a lit move tile behind a rock and a wright).
    let litT = Infinity;
    let lx = -1;
    let ly = -1;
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
        if (selection && t >= 0 && t < litT && isLegal(x, y)) {
          // Its top face only: a ray that enters a lit column through its side missed the tile.
          const r = cam.ray;
          const at = r.origin[1]! + r.dir[1]! * t;
          if (Math.abs(at - top) < 0.02) {
            litT = t;
            lx = x;
            ly = y;
          }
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
    // The same for a lit tile hidden behind terrain (the ray entered a rock, hill or house
    // through its side, not a tile's top): the lit tile was what the tap meant.
    if (lx >= 0 && hx >= 0 && (lx !== hx || ly !== hy)) {
      const r = cam.ray;
      const atY = r.origin[1]! + r.dir[1]! * tileT;
      const front = solidTop(
        model.tile(hx, hy)!.kind,
        see >= 0.5 || occl.tileFade[hy * model.w + hx]! > 0.5,
      );
      if (Math.abs(atY - front) >= 0.02) return asPick(lx, ly);
    }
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
      for (let i = 0; i < model.units.length; i++) {
        const v = model.units[i]!;
        if (v.gone || v.alpha < 0.3) continue;
        // Well inside a bare tile, the selected wright's own body never takes the tap (ux10).
        if (deep && selection && v.id === selection.unit) continue;
        if (!bodyRect(v, bodyR)) continue;
        targets.rect(-(i + 1), fadedUnit(i) ? 0 : 1, bodyR.x0, bodyR.y0, bodyR.x1, bodyR.y1);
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
        submerged: u.submerged,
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

  /** hero30: a house, a rock or a hill stands on this tile (a unit beside it steps aside). */
  const propAt = (x: number, y: number): boolean => {
    const k = model.tile(x, y)?.kind;
    return k === 'house' || k === 'rock' || k === 'mountain';
  };

  /** Per frame: place every model where playback has its view, pose it, light it. */
  const driveUnits = (dt: number): void => {
    stepNudges(model.units, dt, propAt);
    for (let i = 0; i < model.units.length; i++) {
      const u = model.units[i]!;
      if (!units.has(u.id)) continue;
      if (u.gone && u.pose !== 'die') {
        // Parked far under the sea, and never x-rayed there: its silhouette showed through the
        // board as a stray hero-coloured "pin" after a fall (critic8 P1, Wren).
        units.place(u.id, 0, SEA_Y - 4, 0);
        units.setXray(u.id, false);
        continue;
      }
      const cx = space.wx(u.x) + (u.size - 1) / 2;
      const cz = space.wz(u.y) + (u.size - 1) / 2;
      // The Anchor faces along its throw, so one anchor sits on each lane (units2 ask 3).
      const it = u.intent;
      if (it && it.kind === 'line' && it.drag && !u.frozen) {
        u.facing = Math.atan2(-DIR_Y[it.dir], DIR_X[it.dir]);
      }
      units.place(
        u.id,
        cx + nudgeX(u.nudge),
        feetAt(u) + u.lift,
        cz + nudgeZ(u.nudge),
        u.facing + u.spin + Math.PI / 2,
      );
      // death7: a dying unit's whirl, tumble and slump (feel7 C1); 0/1 otherwise.
      units.deathPose(u.id, u.tumble, u.squat, u.pitch, u.scale * crowdScale(u));
      // fall9: no x-ray for a unit below the board's top (going down a chasm, sinking): its
      // silhouette drew through the board as a flat smear (critic8 P1).
      units.setXray(u.id, u.lift > -0.15);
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
      const c = isHero(u.def) && HEROES[u.def].ability === 'rime' ? RIME_LIGHT : CHARGE_LIGHT;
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

  /**
   * Refine3 #3 (overlay3): a see-through copy of the hinted wright on the tile her move ends on,
   * so "move to the glow" shows the wright already standing there. A model of her kind under
   * its own id, faded; removed when the hint goes.
   */
  const HINT_GHOST = 'hint-ghost';
  const HINT_GHOST_ALPHA = 0.45;
  let hintGhostKind: ModelKind | null = null;
  const placeHintGhost = (): void => {
    const h = overlays.hint;
    const u = h?.move ? model.unitById(h.unit) : null;
    const kind = u ? unitKindOf(u.def) : null;
    if (!h?.move || !u || !kind || !model.tile(h.move.x, h.move.y)) {
      if (hintGhostKind) units.remove(HINT_GHOST);
      hintGhostKind = null;
      return;
    }
    if (hintGhostKind !== kind) {
      if (hintGhostKind) units.remove(HINT_GHOST);
      units.add(HINT_GHOST, kind);
      hintGhostKind = kind;
    }
    const t = model.tile(h.move.x, h.move.y)!;
    // Facing the way she walks, so the copy reads as "she goes here".
    const yaw = Math.atan2(-(h.move.y - u.y), h.move.x - u.x);
    units.place(
      HINT_GHOST,
      space.wx(h.move.x) + (u.size - 1) / 2,
      standOf(t.kind),
      space.wz(h.move.y) + (u.size - 1) / 2,
      yaw + Math.PI / 2,
    );
    units.setStatus(HINT_GHOST, { frozen: false, mired: false, charge: 0, wounded: false });
    units.setFade(HINT_GHOST, HINT_GHOST_ALPHA);
  };

  /**
   * fall9 (critic8 P2): a see-through copy of each unit a preview pushes, standing on the tile
   * it lands on (a death's tile gets the skull chip instead). Like the Hint's ghost: models of
   * the unit's kind under their own ids, faded; removed when the preview goes.
   */
  const PUSH_GHOSTS = 3;
  const pushGhostKind: (ModelKind | null)[] = [null, null, null];
  const placePushGhosts = (): void => {
    let n = 0;
    for (const l of overlays.landings) {
      if (n >= PUSH_GHOSTS) break;
      if (l.dies) continue;
      const u = model.unitById(l.unit);
      const kind = u ? unitKindOf(u.def) : null;
      const t = model.tile(l.bx, l.by);
      if (!u || !kind || !t) continue;
      const id = `push-ghost-${n}`;
      if (pushGhostKind[n] !== kind) {
        if (pushGhostKind[n]) units.remove(id);
        units.add(id, kind);
        pushGhostKind[n] = kind;
      }
      // Shoved, it keeps facing the way it did (units' 'slide').
      units.place(
        id,
        space.wx(l.bx) + (u.size - 1) / 2,
        standOf(t.kind),
        space.wz(l.by) + (u.size - 1) / 2,
        u.facing + Math.PI / 2,
      );
      units.setStatus(id, { frozen: u.frozen, mired: false, charge: 0, wounded: false });
      units.setFade(id, HINT_GHOST_ALPHA);
      n++;
    }
    for (let i = n; i < PUSH_GHOSTS; i++) {
      if (pushGhostKind[i]) units.remove(`push-ghost-${i}`);
      pushGhostKind[i] = null;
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

  /**
   * camera17 (D-030d): the frame is fixed for the battle. A new battle starts from the base fit
   * (pan home) once; after that nothing pans or zooms but the player's own pinch or drag: not a
   * pick, not a playback, not a new turn.
   */
  let seenLayouts = -1;
  const frameUnits = (): void => {
    if (ctx.ui.layout.formFactor !== 'phone-portrait' || model.w <= 0) return;
    fitCamera();
    // A new battle drops a pinch left from the last one, too.
    if (rehome) cam.resetView();
    rehome = false;
  };

  const layer: BoardView = {
    core,
    renderCore: core,
    camera: {
      get zoom() {
        return cam.targetZoom;
      },
      get pitch() {
        return cam.currentPitch;
      },
      focus(tile) {
        // A wright's focus leaves the framing be (D-030c). Null gives the whole board back after
        // a pinch; in portrait at zoom 1 the pan stays (frame4: no re-centre on a deselect).
        if (!tile && (cam.targetZoom !== 1 || ctx.ui.layout.formFactor !== 'phone-portrait')) {
          cam.resetView();
          rehome = true;
        }
      },
      panBy(dx, dy) {
        fitCamera();
        cam.panBy(dx, dy);
      },
      zoomAt(px, py, factor) {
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
      if (b) newBoard(b);
      model.sync(b);
      overlays.dropGoal = dropGoalOf(b);
      syncModels(true);
      // hook28: a battle's first turn, untouched: its signature moments are still to come.
      if (b && b.turn <= 1 && (b.turnActions?.length ?? 0) === 0) playback.freshBattle();
      if (b) playback.synced(b.phase, (b.turnActions?.length ?? 0) === 0);
      // The preview was of the old state.
      overlays.diff.setState(state);
      overlays.resetPreview();
      overlays.setPreview(null);
      health.setPreview(null, model.units);
      placePushGhosts();
      keepTouched(null);
      frameUnits();
    },

    play(events: readonly GameEvent[], state: GameState): number {
      const secs = playback.play(events, state);
      overlays.dropGoal = dropGoalOf(state.battle);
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
      impact.frame();
      playback.update(dt);
      // impact7: a hit-stop holds the units, the pops' clocks and (through `impact.held`) fx;
      // the camera (its kick) and the board's idle time run on.
      const held = impact.held(dt);
      // A new layout (the HUD's free rect settling, a rotation) refits; the pan was re-clamped.
      if (cam.layouts !== seenLayouts) {
        fitCamera();
        seenLayouts = cam.layouts;
        frameUnits();
      }
      juice.update(held);
      driveUnits(held);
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
          const a = 1 - f * (1 - UNIT_FADE_ALPHA);
          // Polish5 (critic4 #16): a spent wright stays solid, only dimmed; the see-through
          // alpha turned her into a flat grey disc that read as another object.
          units.setFade(u.id, a);
          // fall9: a unit going into the dark (a chasm drop, a sinking death) darkens as it goes.
          units.setDim(u.id, Math.max(spent.has(u.id) ? 1 : 0, 1 - u.alpha));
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
        health.threatened = overlays.threatUnits;
        health.threatDmg = overlays.threatDmg;
        health.diamonds = diamondBoxes();
        const bodies = bodyBoxes();
        health.bodies = bodies;
        placeHintPin(see >= 0.5);
        health.yieldTo = pinTile ? hintBox : null;
        health.yieldTile = pinTile;
        health.frame(model.units, plateRect, see >= 0.5);
        juice.frame();
        boardBadges.plates = see >= 0.5 ? null : health.boxes;
        boardBadges.frame(overlays.badgesOut, badgeProject, see < 0.5, bodies);
      }
      drawer.frame = null;
    },

    pick,

    select(sel): void {
      selection = sel;
      overlays.sel = sel;
      // A unit the armed ability can target never fades for occlusion (units4).
      occl.keepTiles = sel && sel.targets.length > 0 ? sel.targets : null;
      // The picked wright never fades either (polish7): the one acting is never a ghost.
      occl.keepSelf = sel ? sel.unit : null;
      // Her plate names her, in her card's colour (readable1): the card and the unit match.
      // The picked wright hops (juice lane).
      if (sel && sel.unit !== health.picked) playback.hop(sel.unit);
      health.picked = sel ? sel.unit : null;
      health.targetTiles = sel && sel.targets.length > 0 ? sel.targets : null;
    },

    hover(tile): void {
      overlays.hoverTile = tile;
    },

    focusIntent(unit): void {
      overlays.focus = unit;
    },

    tapFlash(tile, kind): void {
      overlays.tapFlash(tile.x, tile.y, kind);
    },

    showPreview(preview: Preview | null): void {
      overlays.setPreview(preview);
      health.setPreview(preview, model.units);
      keepTouched(preview);
      placePushGhosts();
    },

    setSeeThrough(on: boolean): void {
      seeTo = on ? 1 : 0;
    },

    setReady(ready): void {
      overlays.ready = ready;
      const next = new Set<string>();
      if (ready) {
        for (const u of model.units)
          if (u.side === 'wright' && !ready.includes(u.id)) next.add(u.id);
      }
      spent = next;
    },

    hintHit(px, py): boolean {
      return onHint(px, py);
    },

    hintRect() {
      return pinTile ? hintBox : null;
    },

    showHint(h): void {
      overlays.hint = h
        ? {
            unit: h.unit,
            move: h.move ? { x: h.move.x, y: h.move.y } : null,
            target: h.target ? { x: h.target.x, y: h.target.y } : null,
          }
        : null;
      placeHintGhost();
    },

    highlight(tiles, unit): void {
      overlays.cueTiles = tiles && tiles.length > 0 ? tiles.map((t) => ({ x: t.x, y: t.y })) : null;
      overlays.cueUnit = unit;
    },

    bodyRect(unit: string): { x: number; y: number; w: number; h: number } | null {
      fitCamera();
      const u = model.byId.get(unit);
      if (!u || u.gone || !bodyRect(u, bodyR)) return null;
      return { x: bodyR.x0, y: bodyR.y0, w: bodyR.x1 - bodyR.x0, h: bodyR.y1 - bodyR.y0 };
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
      hintPin.dispose();
      juice.dispose();
      if (impact.isBound(impactTarget)) impact.bind(null);
      boardBadges.dispose();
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

/** fix26a (panel23d bug 2): the edge-drop bonus is still to play for: its chasms are marked. */
function dropGoalOf(b: GameState['battle']): boolean {
  return b?.bonus?.kind === 'fallKill' && bonusLive(b);
}
