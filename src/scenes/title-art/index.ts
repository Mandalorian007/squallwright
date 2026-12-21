/**
 * The title's backdrop: a small iso diorama of the drowned coast at dusk. Rain, a village with
 * its lamps lit, the three wrights on a rise looking out to sea, and a storm there that now and
 * then puts a bolt down into the water.
 *
 * Built from the board's own parts (Terrain, BoardModel, BoardSpace, the unit models, fx's Storm
 * rain and Bolts), with its own camera (camera.ts) and a few cloud lumps drawn through the
 * board's Drawer. Nothing here glows but the lamp windows and the charge bolt.
 *
 * Use (the title scene owns the calls; the engine's stack only updates and renders its top):
 *
 *   enter    const art = mountTitleBackdrop(ctx);
 *   update   art.update(dt);
 *   render   art.render(frame);          // sets the clear colour too
 *   exit     art.dispose();
 *
 * Fast to the first frame: mounting lays only a DOM veil (deep sea) and a scrim behind the
 * title's column; the GPU parts are built on the second `update` (after the buttons have
 * painted) and the veil fades out once the art's first frame is drawn.
 *
 * The flash: every strike lifts the sky through one envelope (flash.ts), at most one onset per
 * 0.5 s (the battle's gap, D-026) and a smooth (1 - t)² decay; under reduced motion the camera holds still and the flash
 * is halved. `update` and `render` allocate nothing.
 */
import { clonePostSettings } from '@thunderclap-engine/engine/post';
import {
  createRenderCore,
  DEPTH_FORMAT,
  type Frame,
  Lights,
  type PointLight,
  type RenderCore,
  Transform,
} from '@thunderclap-engine/engine/render';
import { Bolts } from '../../fx/bolts';
import { effectScale, readView } from '../../fx/budget';
import { BoardSpace as FxSpace } from '../../fx/space';
import { Storm } from '../../fx/storm';
import { motionScale, onReducedMotion } from '../../game/a11y/motion';
import type { SwCtx } from '../../game/engine';
import { LOOK } from '../../game/look';
import { boardPost } from '../../render';
import { createAssets } from '../../render/assets';
import { HEX, lin, lin3, mixLin } from '../../render/colors';
import { BoardSpace, LAND_Y, SEA_Y } from '../../render/layout';
import { BoardModel, newTileView } from '../../render/model';
import { Terrain } from '../../render/terrain';
import { createUnitModels, type UnitModels } from '../../render/units';
import type { BattleState } from '../../rules/types';
import { aspectT, TitleCamera } from './camera';
import {
  buildTiles,
  CLOUDS,
  CURTAINS,
  RISE_H,
  SIZE,
  STORM,
  STRIKE_ZONE,
  stormAt,
  WRIGHTS,
  worldX,
  worldZ,
} from './diorama';
import { TitleDrawer } from './drawer';
import { FlashGovernor, StrikeClock } from './flash';
import { mountScrim, type Scrim } from './scrim';

export { FLASH_DECAY, FLASH_GAP, FlashGovernor, StrikeClock } from './flash';

export interface TitleBackdrop {
  /** Step the art (call from the title scene's update). */
  update(dt: number): void;
  /** Draw the art into `frame` (call from the title scene's render; it sets the clear colour). */
  render(frame: Frame): void;
  /** Take it all down and put the renderer's core, camera and post back. */
  dispose(): void;
  /** True once the GPU parts are built and a frame of them has been drawn. */
  readonly ready: boolean;
  /** Dev and screenshots: strike now (the flash limit still holds), or hold time still. */
  readonly debug: { strike(): void; paused: boolean };
  /** Probes (dev, tests): flash onsets so far, the flash now, strikes so far. */
  readonly stats: { readonly onsets: number; readonly flash: number; readonly strikes: number };
}

export interface TitleBackdropOptions {
  /** Where the scrim and veil go (default: the overlay's hud layer, under the panels). */
  layer?: HTMLElement;
  /** Strike timing seed (default 7). */
  seed?: number;
}

const AMBIENT = LOOK ? lin3(LOOK.light.ambient, LOOK.light.ambientK * 0.8) : lin3('#6f8f9e', 0.55);
/** What a full flash adds to the ambient: a cold lift (not a glow; nothing is emissive). */
const FLASH_AMBIENT = lin3('#b8ccd4', 0.35);
const MOON = LOOK ? lin3(LOOK.light.key, LOOK.light.keyK * 0.7) : lin3('#a9c2cc', 1.2);
const CLEAR = LOOK ? lin(LOOK.sky.top) : lin(HEX.deepSea, 1, 0.32);
/** The flash's light in the cloud and on the water where the bolt lands. */
const CHARGE_LIGHT = lin3(HEX.charge, 1);
/**
 * The cell's light layer (glow5). The moon skips it, so the lumps are flat silhouettes in the
 * ambient, a dark mass on the sky, not moonlit balls (the moon's sheen on the anvil read as a pale
 * blob in the corner of a landscape phone, and as teal blobs over the title in portrait). The
 * flash's lights still reach it, so the cell lights up when it strikes.
 */
const CLOUD_LAYER = 8;
const CLOUD_TOP = mixLin(HEX.slate, HEX.deepSea, 0.1, 0.62);
const CLOUD = mixLin(HEX.slate, HEX.deepSea, 0.2, 0.62);
const CLOUD_LOW = mixLin(HEX.slate, HEX.deepSea, 0.55, 0.45);
const CURTAIN = mixLin(HEX.slate, HEX.gale, 0.25, 0.7, 0.2);
const RISE_SIDE = lin(HEX.sideRight, 1, 1.05);
const RISE_TOP = mixLin(HEX.moss, HEX.slate, 0.68, 1.1);

/** Updates before the GPU build (the first paint goes to the title's DOM). */
const BUILD_AFTER = 2;

interface Built {
  core: RenderCore;
  prevCore: RenderCore | null;
  assets: ReturnType<typeof createAssets>;
  terrain: Terrain;
  units: UnitModels;
  storm: Storm;
  bolts: Bolts;
  lights: Lights;
  cloudLight: PointLight;
  strikeLight: PointLight;
}

export function mountTitleBackdrop(ctx: SwCtx, opts: TitleBackdropOptions = {}): TitleBackdrop {
  const renderer = ctx.renderer;
  const scrim: Scrim = mountScrim(opts.layer ?? ctx.ui.layers.hud);
  const cam = new TitleCamera();
  const drawer = new TitleDrawer();
  // One transform per fixed part, turned and scaled once: a frame only moves the clouds and
  // the curtains with the cell (no per-frame numbers cross a call; see TitleDrawer.meshAt).
  const cloudT = CLOUDS.map((c, i) =>
    TitleDrawer.turned(i * 0.7).setScale(c[3] * 2, c[4] * 2, c[5] * 2),
  );
  const cloudCol = CLOUDS.map((c) => (c[1] < 3.6 ? CLOUD_LOW : c[1] > 8.5 ? CLOUD_TOP : CLOUD));
  const curtainT = CURTAINS.map((c) => new Transform().setScale(c[2], STORM.base, c[3]));
  const riseT = RISE_TILES.flatMap((w) => {
    const x = worldX(w[0]);
    const z = worldZ(w[1]);
    return [
      new Transform()
        .setPosition(x, LAND_Y + RISE_H / 2 - 0.05, z)
        .setScale(0.965, RISE_H - 0.1, 0.965),
      new Transform().setPosition(x, LAND_Y + RISE_H - 0.05, z).setScale(0.965, 0.1, 0.965),
    ];
  });
  const governor = new FlashGovernor();
  const clock = new StrikeClock(opts.seed ?? 7);
  const canvas = ctx.surface.canvas;

  let motion = 1;
  let flashScale = 1;
  const applyMotion = (): void => {
    motion = motionScale(0);
    flashScale = motionScale(0.5);
    cam.motion = motion;
  };
  applyMotion();
  const offMotion = onReducedMotion(applyMotion);

  // What the camera frames: each land tile's top corners and the foot of its column, and the
  // wrights' heads. Looks round the island's middle.
  {
    const d = buildTiles();
    const pts: number[] = [];
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (let y = 0; y < d.h; y++)
      for (let x = 0; x < d.w; x++) {
        if (d.tiles[y * d.w + x]!.kind === 'chasm') continue;
        const wx = worldX(x);
        const wz = worldZ(y);
        sx += wx;
        sz += wz;
        n++;
        for (let k = 0; k < 4; k++) {
          const cx = wx + (k & 1 ? 0.5 : -0.5);
          const cz = wz + (k & 2 ? 0.5 : -0.5);
          pts.push(cx, LAND_Y, cz, cx, SEA_Y + 0.6, cz);
        }
      }
    for (const w of WRIGHTS) pts.push(worldX(w.x), RISE_H + 1.2, worldZ(w.y));
    cam.setIsland(new Float32Array(pts), sx / n, sz / n);
  }

  /** The cell's centre this frame (it moves with the screen's shape). */
  const storm = { x: STORM.x, z: STORM.z };
  let paused = false;
  let built: Built | null = null;
  let updates = 0;
  let drawn = false;
  let disposed = false;
  let strikes = 0;
  let time = 0;
  let prevCamera = ctx.camera;
  let prevPost = clonePostSettings(ctx.post.settings);

  const build = (): Built => {
    const core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT });
    const prevCore = renderer.core;
    renderer.core = core;
    prevCamera = ctx.camera;
    prevPost = clonePostSettings(ctx.post.settings);
    ctx.post.set(boardPost());
    ctx.setCamera(cam.camera);

    const d = buildTiles();
    const space = new BoardSpace();
    space.resize(d.w, d.h);
    const model = new BoardModel();
    model.w = d.w;
    model.h = d.h;
    model.tiles = d.tiles.map((t) => {
      const v = newTileView();
      v.kind = t.kind;
      v.wet = t.wet;
      return v;
    });
    model.terrainVersion++;
    const assets = createAssets(renderer);
    const terrain = new Terrain(renderer, assets, model, space);

    const units = createUnitModels(renderer, { capacity: 1 });
    for (const w of WRIGHTS) {
      const x = worldX(w.x);
      const z = worldZ(w.y);
      // Each looks out to the storm.
      const yaw = Math.atan2(STORM.x - x, STORM.z - z) + w.turn;
      units.add(w.id, w.id);
      units.place(w.id, x, LAND_Y + RISE_H, z, yaw);
    }

    const storm = new Storm(core, renderer);
    storm.setCard(null);
    storm.setScale(effectScale(readView()));
    storm.snap();
    const fx = new FxSpace();
    fx.sync({ width: d.w, height: d.h, tiles: d.tiles } as unknown as BattleState);
    storm.rebuildOcclusion(fx);
    const bolts = new Bolts(core);

    const lights = new Lights();
    lights.ambient.set(AMBIENT);
    lights.sun.direction = [-0.42, -0.7, -0.58];
    lights.sun.color = MOON;
    lights.sun.layers = ~CLOUD_LAYER >>> 0;
    lights.sun.shadow = { extent: 9, size: 1024 };
    const cloudLight: PointLight = {
      position: new Float32Array(3),
      color: new Float32Array(3),
      radius: 10,
    };
    const strikeLight: PointLight = {
      position: new Float32Array(3),
      color: new Float32Array(3),
      radius: 5,
    };
    return {
      core,
      prevCore,
      assets,
      terrain,
      units,
      storm,
      bolts,
      lights,
      cloudLight,
      strikeLight,
    };
  };

  const strike = (b: Built): void => {
    if (!governor.trigger(0.65 + 0.35 * clock.random())) return;
    const a = clock.random() * Math.PI * 2;
    const r = Math.sqrt(clock.random()) * STRIKE_ZONE.r;
    const x = storm.x + STRIKE_ZONE.dx + Math.cos(a) * r;
    const z = storm.z + STRIKE_ZONE.dz + Math.sin(a) * r;
    b.bolts.strike(x, SEA_Y, z);
    const p = b.strikeLight.position as Float32Array;
    p[0] = x;
    p[1] = SEA_Y + 0.8;
    p[2] = z;
    strikes++;
  };

  const drawClouds = (): void => {
    const a = built!.assets;
    drawer.receiveShadow = false;
    drawer.layers = CLOUD_LAYER;
    for (let i = 0; i < CLOUDS.length; i++) {
      const c = CLOUDS[i]!;
      // A slow boil in the cell (held still under reduced motion).
      const roll = motion * 0.1 * Math.sin(time * 0.21 + i * 1.7);
      cloudT[i]!.setPosition(
        storm.x + c[0] + roll,
        SEA_Y + c[1] + roll * 0.4,
        storm.z + c[2] - roll * 0.5,
      );
      drawer.meshAt(cloudT[i]!, a.ball, a.solid, cloudCol[i]!, 1, false);
    }
    for (let i = 0; i < CURTAINS.length; i++) {
      const c = CURTAINS[i]!;
      curtainT[i]!.setPosition(storm.x + c[0], SEA_Y + STORM.base / 2, storm.z + c[1]);
      drawer.meshAt(curtainT[i]!, a.cube, a.ghost, CURTAIN, 0.6, false);
    }
    drawer.layers = 1;
    drawer.receiveShadow = true;
  };

  const drawRise = (): void => {
    const a = built!.assets;
    for (let i = 0; i < riseT.length; i++) {
      drawer.meshAt(riseT[i]!, a.cube, a.solid, i & 1 ? RISE_TOP : RISE_SIDE, 1, true);
    }
  };

  return {
    update(dt: number): void {
      if (disposed || paused) return;
      updates++;
      if (!built) {
        if (updates >= BUILD_AFTER) built = build();
        return;
      }
      time += dt;
      cam.update(dt);
      governor.update(dt);
      if (clock.step(dt)) strike(built);
      built.storm.update(dt);
      built.bolts.update(dt);
      built.units.update(dt);
    },

    render(frame: Frame): void {
      frame.clearColor.r = CLEAR[0];
      frame.clearColor.g = CLEAR[1];
      frame.clearColor.b = CLEAR[2];
      const b = built;
      if (!b || disposed) return;
      const cw = canvas.clientWidth || canvas.width;
      const ch = canvas.clientHeight || canvas.height;
      cam.fit(cw, ch);
      stormAt(aspectT(cw / Math.max(1, ch)), storm);
      const cp = b.cloudLight.position as Float32Array;
      // In front of the cell (towards the camera), so the faces we see take the flash.
      cp[0] = storm.x + 3.2;
      cp[1] = SEA_Y + STORM.base + 2.4;
      cp[2] = storm.z + 3.2;

      const f = governor.value * flashScale;
      const L = b.lights;
      L.ambient[0] = AMBIENT[0] + FLASH_AMBIENT[0] * f;
      L.ambient[1] = AMBIENT[1] + FLASH_AMBIENT[1] * f;
      L.ambient[2] = AMBIENT[2] + FLASH_AMBIENT[2] * f;
      L.points.length = 0;
      frame.lights = L;
      drawer.frame = frame;
      b.terrain.draw(drawer, time, 0);
      for (let i = 0; i < b.terrain.lampCount; i++) L.points.push(b.terrain.lamps[i]!);
      if (f > 0.002) {
        const cc = b.cloudLight.color as Float32Array;
        const sc = b.strikeLight.color as Float32Array;
        for (let i = 0; i < 3; i++) {
          cc[i] = CHARGE_LIGHT[i]! * 6 * f;
          sc[i] = CHARGE_LIGHT[i]! * 4 * f;
        }
        L.points.push(b.cloudLight, b.strikeLight);
      }
      drawRise();
      drawClouds();
      b.units.render(frame);
      drawer.frame = null;
      if (!drawn) {
        drawn = true;
        scrim.reveal();
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      offMotion();
      scrim.remove();
      const b = built;
      built = null;
      if (!b) return;
      b.storm.destroy();
      b.bolts.destroy();
      b.units.destroy();
      b.terrain.destroy();
      b.assets.destroy();
      ctx.setCamera(prevCamera);
      ctx.post.set(prevPost);
      renderer.core = b.prevCore;
      b.core.destroy();
    },

    get ready() {
      return drawn;
    },

    debug: {
      strike(): void {
        if (built) strike(built);
      },
      get paused() {
        return paused;
      },
      set paused(on: boolean) {
        paused = on;
      },
    },

    stats: {
      get onsets() {
        return governor.onsets;
      },
      get flash() {
        return governor.value * flashScale;
      },
      get strikes() {
        return strikes;
      },
    },
  };
}

/** The rise's tiles (x, y), from the map. */
const RISE_TILES: (readonly [number, number])[] = (() => {
  const d = buildTiles();
  const out: (readonly [number, number])[] = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (d.rise[y * SIZE + x]) out.push([x, y] as const);
  return out;
})();
