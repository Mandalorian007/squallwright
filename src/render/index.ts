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
import { LOOK } from '../game/look';
import { onResize, safeInsets } from '../game/mobile';
import type { BoardCameraControl, Pick, RenderLayer } from '../game/view';
import type { Coord, GameEvent, GameState, Preview, UnitId } from '../rules/types';
import { hudKeepouts } from '../ui/layout';
import { createAssets } from './assets';
import { boardQuery } from './board-query';
import { BoardCamera, KEEP_PX } from './camera';
import { HEX, lin, lin3 } from './colors';
import { Drawer } from './draw';
import { Floaters } from './floaters';
import { fitFrame, PITCH_MAX, SKIRT } from './frame';
import { HealthPips } from './health';
import { type ImpactTarget, impact } from './impact';
import { DIR_X, DIR_Y } from './intents';
import { BoardSpace, LAND_Y, SEA_Y, solidTop, standOf, topOf } from './layout';
import { BoardModel, type UnitView } from './model';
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
 * Frame8: phone portrait crops again, a little. Rough5 fitted the whole 8×8 diamond into the
 * width (47 px tiles at 390, 43.5 at 360) and the steep pitch filled the height; the units came
 * out tiny and ~100 px of sky sat between the board and the bars. Now the side tips may run past
 * the screen until a tile is PORTRAIT_TILE across, but each side corner tile keeps its centre
 * PORTRAIT_CROP_KEEP px inside the screen (three quarters of it shows), so only those two tiles
 * are ever cut. A one-finger drag pans as far as the overhang (taps stay taps, gestures.ts
 * SLOP), and `frameUnits` / `follow` pan the action on screen. Board3 cut more (tips' centres
 * on the edge, 56 px tiles), which critic4 read as a clipped board.
 * integrate12: the cap rises to 60 px. The corner keep stays at 12 px, because a lit move tile on
 * a tip must stay tappable (edge-hint.spec). The steeper pitch and the banner band leaving the
 * board are what let the board grow.
 *
 * hud13 (wave 13): the dock gave the board ~130 px of height, but the width binds. The keep goes
 * to -4: an empty side tip tile's centre may sit on the screen edge (half of it shows; the edge
 * hint marks it when it holds something, D-031). Frame9's keep span still keeps every house,
 * unit and mark whole, so a board with things on its tips stays as it was.
 */
const PORTRAIT_TILE = 60;
/** polish14: CSS px from the portrait free rect's top (under the help line) to the land's tip. */
const PORTRAIT_TOP = 20;
/**
 * polish14: -12. Tiles were stuck at ~54.6 px at 390 because the keep span nearly always reached
 * the tiles one in from both tips and kept them whole. Now the span keeps only the middle half
 * of its end tiles (KEEP_HALF), and an empty tip's centre may sit up to 12 px off screen. A pick's
 * follow still pans every lit tile's centre on, and the edge hint marks tips that hold something.
 */
const PORTRAIT_CROP_KEEP = -12;
/**
 * Frame8: phone landscape keeps the island's whole cliff on screen (world units under the land,
 * down to the column bottoms in the sea, terrain.ts BASE_Y): with a sliver of it the island ran
 * off the screen's bottom.
 */
const LANDSCAPE_SKIRT = 1.3;
/**
 * How much of a followed tile's half-width (and height) a pick keeps on screen: past 0.75, so
 * a followed corner tile is never "partly off" for the edge chevron (edge-hint.ts).
 */
const FOLLOW_KEEP = 0.8;
/**
 * Frame4: at rest, where most of every must-see tile cannot be on screen at once (both tips hold
 * something at 360 wide), each keeps its body instead: a house or a unit stands within 0.3 of
 * a tile's width of its centre.
 */
const BODY_KEEP = 0.6;
/** CSS px a followed tile keeps from the screen's sides. */
const FOLLOW_MARGIN = 2;
/** Most a unit's pick box rises above its feet, world units (per tile of size). */
const PICK_TALL = { wright: 1.0, drowned: 0.8 };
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
  let lastBattle: GameState['battle'] | null = null;
  let mustKey = '';
  /** A new battle: the next `frameUnits` starts from the base fit (pan home) once. */
  let rehome = true;
  /** A new map (its size, houses or spawn zone): frame it from the base fit once. */
  const newBoard = (b: NonNullable<GameState['battle']>): void => {
    let key = `${b.width}x${b.height}`;
    for (const c of b.spawnZone) key += `,${c.x}.${c.y}`;
    for (let i = 0; i < b.tiles.length; i++) if (b.tiles[i]!.kind === 'house') key += `;${i}`;
    if (key === mustKey && b.seq >= keepSeq) return;
    mustKey = key;
    rehome = true;
    keepLo = Infinity;
    keepHi = -Infinity;
    keepEase = false;
    keepCalm = false;
    selLo = Infinity;
    selHi = -Infinity;
    selTurn = -1;
  };
  /**
   * Frame9 (critic8 P1): the portrait crop never hides what matters. The view-x span of every
   * tile holding a house, a living unit, a shown spawn mark, a chasm or a fixed enemy strike
   * (each Drowned's melee, lob, flood or lightning tiles) is kept wholly on screen; only empty
   * side tips may run off. The span only grows within a battle (a calm board does not breathe
   * in and out), and a grown span eases the board out from the view on screen.
   */
  let keepLo = Infinity;
  let keepHi = -Infinity;
  let keepSeq = 0;
  let keepEase = false;
  /** The span was last grown on the calm opening turn (R-10.1b). */
  let keepCalm = false;
  /** A keep span grew mid-battle: `frameUnits` again once the eased zoom lands. */
  let reframe = false;
  const keepTile = (x: number, y: number): void => {
    if (!space.inside(x, y)) return;
    const v = cam.viewX(space.wx(x), space.wz(y));
    if (v < keepLo) {
      keepLo = v;
      keepEase = true;
    }
    if (v > keepHi) {
      keepHi = v;
      keepEase = true;
    }
  };
  /** Each tile the portrait frame must keep whole: see `growKeep`. */
  const eachKeep = (
    b: NonNullable<GameState['battle']>,
    fn: (x: number, y: number) => void,
  ): void => {
    for (let i = 0; i < b.tiles.length; i++) {
      const k = b.tiles[i]!.kind;
      if (k === 'house' || k === 'chasm') fn(i % b.width, Math.floor(i / b.width));
    }
    if (b.phase === 'deploy') for (const c of b.deploy) fn(c.x, c.y);
    for (const m of b.spawns) if (!m.hidden) fn(m.x, m.y);
    for (const u of b.units) {
      for (let dy = 0; dy < u.size; dy++)
        for (let dx = 0; dx < u.size; dx++) fn(u.x + dx, u.y + dy);
      const it = u.intent;
      if (!it) continue;
      if (it.kind === 'melee') fn(u.x + it.dx, u.y + it.dy);
      else if (it.kind === 'lob') fn(it.x, it.y);
      else if (it.kind === 'flood') {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) fn(it.x + dx, it.y + dy);
      } else if (it.kind === 'strikes') for (const c of it.tiles) fn(c.x, c.y);
    }
  };
  /**
   * edges16: a pick's lit tiles (her moves and targets) join the kept span until the player's
   * turn ends, so each lit tile is wholly on screen: the board eases out a little on the pick
   * that needs it (an empty side tip in reach) and holds there for the turn, then the next turn
   * starts from the battle's own span again. A pick that reaches no further changes nothing.
   */
  let selLo = Infinity;
  let selHi = -Infinity;
  let selTurn = -1;
  const applyKeep = (ease: boolean): void => {
    const lo = Math.min(keepLo, selLo);
    const hi = Math.max(keepHi, selHi);
    if (Number.isFinite(lo)) cam.setKeep(lo, hi, ease);
    else cam.setKeep(Number.NaN, Number.NaN);
  };
  /** A new player turn (or none): the pick extension is dropped. Whether there was one. */
  const turnKeep = (b: NonNullable<GameState['battle']>): boolean => {
    const turn = b.phase === 'player' ? b.turn : -1;
    if (turn === selTurn) return false;
    selTurn = turn;
    const had = Number.isFinite(selLo);
    selLo = Infinity;
    selHi = -Infinity;
    return had;
  };
  const growKeep = (b: NonNullable<GameState['battle']>): void => {
    keepSeq = b.seq;
    const was = keepLo;
    // calm16 (R-10.1b): the opening marks (often on the board's far tips) widen the span for the
    // calm turn only. At the first rise it starts again from the board as it now stands, easing,
    // so the rest of the battle keeps the board as large as before the calm opening.
    if (keepCalm && !b.calm) {
      keepLo = Infinity;
      keepHi = -Infinity;
    }
    keepCalm = b.calm === true;
    keepEase = false;
    eachKeep(b, keepTile);
    const dropped = turnKeep(b);
    // The first fit of a board takes its span at once; a later growth (or a pick's extension
    // dropped) eases from the view on screen.
    const ease = (keepEase || dropped) && Number.isFinite(was);
    // Once the scale has eased, frame the action again at the new scale.
    if (ease) reframe = true;
    applyKeep(ease);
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
      cam.cropKeep = Number.NaN;
      cam.skirt = LANDSCAPE_SKIRT;
      cam.alignBottom = false;
      cam.alignTop = Number.NaN;
      cam.fit(cw, ch, fitRect);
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
    fitRect.x = x0;
    fitRect.y = y0;
    fitRect.width = Math.max(0, x1 - x0);
    fitRect.height = Math.max(0, y1 - y0);
    // The HUD's step banners (TELEGRAPH, the Drowned act) used to hang from the portrait free
    // rect's top, and the board's land kept a banner's height (~76 px) of sky under them.
    // integrate12: portrait lays the banner over the help line under the board instead (hud.ts
    // placeFloats), as the rails' top band does, so the land may rise into that sky.
    const band = 0;
    cam.topBand = useFree ? Math.max(0, f.y + band - y0) : 0;
    const portrait = ff === 'phone-portrait';
    cam.pitchMax = portrait ? PORTRAIT_PITCH_MAX : PITCH_MAX;
    cam.cropKeep = portrait ? PORTRAIT_CROP_KEEP : Number.NaN;
    cam.cropTile = PORTRAIT_TILE;
    cam.skirt = SKIRT;
    // polish14: the spare height no longer goes over the board as dead sky (frame8): the land
    // sits PORTRAIT_TOP px under the help line, and what is left lies below, by the card lane.
    cam.alignBottom = false;
    cam.alignTop = portrait ? PORTRAIT_TOP : Number.NaN;
    cam.fit(cw, ch, fitRect);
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
  const health = new HealthPips(ctx.ui.layers.layout, (u, out) => {
    if (!unitBox(u, headBox)) return false;
    cam.toScreen(headBox.cx, headBox.y1, headBox.cz, out);
    return true;
  });
  health.quiet = true;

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

  /** Per frame: place every model where playback has its view, pose it, light it. */
  const driveUnits = (dt: number): void => {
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
      units.place(u.id, cx, feetAt(u) + u.lift, cz, u.facing + u.spin + Math.PI / 2);
      // death7: a dying unit's whirl, tumble and slump (feel7 C1); 0/1 otherwise.
      units.deathPose(u.id, u.tumble, u.squat, u.pitch, u.scale);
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
   * Board3: a pick pans the cropped portrait board just far enough that the wright, her moves and
   * her targets are on screen. edges16: each lit tile whole, beside every threat (`follow`).
   * Nothing moves when they already are, so a board that shows them all never slides under the
   * finger.
   */
  let wasBusy = false;
  let seenLayouts = -1;
  const fx = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const span = (): void => {
    fx.x0 = Infinity;
    fx.y0 = Infinity;
    fx.x1 = -Infinity;
    fx.y1 = -Infinity;
  };
  const show = (ax: number, ay: number, keep = FOLLOW_KEEP, margin = FOLLOW_MARGIN): void => {
    const size = cam.tileSizePx();
    const hw = (size.w / 2) * keep;
    const hh = (size.h / 2) * keep;
    cam.keepInView(fx.x0 - hw, fx.y0 - hh, fx.x1 + hw, fx.y1 + hh, ax, ay, margin);
  };
  /**
   * With no pick, after a sync or a playback: what the player must see is panned on screen,
   * by the smallest move, from where the board already is (frame4, D-032 refine4 #7: the camera
   * holds still in the player's turn and never re-centres). In priority: the houses, the living
   * units and the next turn's spawn marks; else the units and the marks; else the wrights. A new
   * battle starts from the base fit once.
   */
  const frameUnits = (): void => {
    if (ctx.ui.layout.formFactor !== 'phone-portrait' || model.w <= 0) return;
    fitCamera();
    if (rehome && cam.targetZoom === 1) cam.homePan();
    rehome = false;
    const b = lastBattle;
    // Frame9: first, every tile the crop keeps (houses, units, marks, chasms, strikes), its middle
    // (KEEP_HALF, polish14) KEEP_PX in: the fit sized the board so that it always fits at zoom 1.
    // edges16: measured in view units at the target scale, so it holds while the scale eases.
    if (b) {
      fxv.lo = Infinity;
      fxv.hi = -Infinity;
      eachKeep(b, addV);
      if (Number.isFinite(fxv.lo) && cam.keepSpanInView(fxv.lo, fxv.hi, KEEP_PX)) return;
    }
    for (let step = 0; step < 5; step++) {
      // 0, 1: everything (most of each tile, then its body); 2, 3: no houses; 4: the wrights.
      const level = step >> 1;
      const keep = step & 1 ? BODY_KEEP : FOLLOW_KEEP;
      span();
      let n = 0;
      for (const u of model.units) {
        if (u.hp <= 0 || (level === 2 && u.side !== 'wright')) continue;
        for (let dy = 0; dy < u.size; dy++)
          for (let dx = 0; dx < u.size; dx++) add(u.x + dx, u.y + dy);
        n++;
      }
      if (n === 0) return;
      if (b && level < 2) {
        for (const m of b.spawns) if (!m.hidden) add(m.x, m.y);
        if (level === 0)
          for (let i = 0; i < b.tiles.length; i++)
            if (b.tiles[i]!.kind === 'house') add(i % b.width, Math.floor(i / b.width));
      }
      if (fx.x1 - fx.x0 <= cw - 2 * FOLLOW_MARGIN - cam.tileSizePx().w * keep || level === 2) {
        // Anchored at the board's centre: a set wider than the screen leaves the view centred.
        cam.toScreen(0, 0, 0, scr);
        show(scr.px, scr.py, keep);
        return;
      }
    }
  };
  /**
   * Add a tile's centre to the span. `ix`, `iy` pull it in (px): the span is grown by the kept
   * half-tile afterwards (`show`), so a tile that needs less of itself on screen comes in less.
   */
  const add = (x: number, y: number, ix = 0, iy = 0): void => {
    const t = model.tile(x, y);
    cam.toScreen(space.wx(x), t ? topOf(t.kind) : 0, space.wz(y), scr);
    if (scr.px + ix < fx.x0) fx.x0 = scr.px + ix;
    if (scr.px - ix > fx.x1) fx.x1 = scr.px - ix;
    if (scr.py + iy < fx.y0) fx.y0 = scr.py + iy;
    if (scr.py - iy > fx.y1) fx.y1 = scr.py - iy;
  };
  const follow = (sel: Parameters<BoardView['select']>[0]): void => {
    if (!sel || ctx.ui.layout.formFactor !== 'phone-portrait') return;
    const u = model.unitById(sel.unit);
    if (!u) return;
    const b = lastBattle;
    if (b && turnKeep(b)) applyKeep(true);
    // edges16: her lit tiles join the kept span (`selLo`), so the fit holds them all whole beside
    // the threats; the board eases out only when one would not fit (an empty side tip in reach).
    let lo = Math.min(keepLo, selLo);
    let hi = Math.max(keepHi, selHi);
    let grew = false;
    const lit = (x: number, y: number): void => {
      if (!space.inside(x, y)) return;
      const v = cam.viewX(space.wx(x), space.wz(y));
      if (v < selLo) selLo = v;
      if (v > selHi) selHi = v;
      if (v < lo || v > hi) grew = true;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    };
    for (const c of sel.reach) lit(c.x, c.y);
    for (const c of sel.targets) lit(c.x, c.y);
    lit(u.x, u.y);
    if (grew) applyKeep(true);
    fitCamera();
    // Then the least pan that shows the threats (houses, units, intents, marks) and every lit
    // tile wholly, KEEP_PX in, measured at the target scale (it holds through the ease out).
    if (b) {
      fxv.lo = Infinity;
      fxv.hi = -Infinity;
      eachKeep(b, addV);
    }
    for (const c of sel.reach) addV(c.x, c.y);
    for (const c of sel.targets) addV(c.x, c.y);
    addV(u.x, u.y);
    // Zoomed in past the span (a pinch): she stays whole, at least.
    cam.keepSpanInView(fxv.lo, fxv.hi, KEEP_PX, cam.viewX(space.wx(u.x), space.wz(u.y)));
  };
  /** A view-x span of tile centres (`addV`): what `keepSpanInView` pans wholly on screen. */
  const fxv = { lo: Infinity, hi: -Infinity };
  const addV = (x: number, y: number): void => {
    if (!space.inside(x, y)) return;
    const v = cam.viewX(space.wx(x), space.wz(y));
    if (v < fxv.lo) fxv.lo = v;
    if (v > fxv.hi) fxv.hi = v;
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
      lastBattle = b ?? null;
      if (b) newBoard(b);
      if (b) growKeep(b);
      model.sync(b);
      syncModels(true);
      if (b) playback.synced(b.phase, (b.turnActions?.length ?? 0) === 0);
      // The preview was of the old state.
      overlays.diff.setState(state);
      overlays.resetPreview();
      overlays.setPreview(null);
      health.setPreview(null, model.units);
      placePushGhosts();
      keepTouched(null);
      if (!selection) frameUnits();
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
      impact.frame();
      playback.update(dt);
      // impact7: a hit-stop holds the units, the pops' clocks and (through `impact.held`) fx;
      // the camera (its kick) and the board's idle time run on.
      const held = impact.held(dt);
      // A playback just ended (an action, the Drowned turn): show the picked wright's action, or
      // with no pick, the units.
      const busyNow = playback.busy;
      // So has a new layout (the HUD's free rect settling, a rotation): the pan was re-clamped.
      if (cam.layouts !== seenLayouts && !busyNow) {
        fitCamera();
        seenLayouts = cam.layouts;
        if (selection) follow(selection);
        else frameUnits();
      } else if (wasBusy && !busyNow) {
        if (selection) follow(selection);
        else frameUnits();
      } else if (reframe && !busyNow && cam.zoom === cam.targetZoom) {
        reframe = false;
        if (!selection) frameUnits();
      }
      wasBusy = busyNow;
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
        health.frame(model.units, plateRect, see >= 0.5);
        juice.frame();
        boardBadges.frame(overlays.badgesOut, badgeProject, see < 0.5, bodies);
      }
      drawer.frame = null;
    },

    pick,

    select(sel): void {
      selection = sel;
      follow(sel);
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
