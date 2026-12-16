/**
 * The 3D orthographic diorama (D-005's candidate): extruded slate columns under an iso ortho
 * camera, the engine's `Weather` rain and `Lightning` on the retained core, a tile-to-tile charge
 * arc, bloom held to the three lights, ray picking with hover, and hold-to-see-through.
 */
import { createGame } from '@thunderclap-engine/engine';
import { mat4, type Scene } from '@thunderclap-engine/engine/core';
import { Lightning, Weather } from '@thunderclap-engine/engine/fx';
import { box, cylinder, extrude, icosphere } from '@thunderclap-engine/engine/geom';
import { createRay, screenRay } from '@thunderclap-engine/engine/input';
import {
  type Camera,
  createRenderCore,
  createStandardMaterial,
  DEPTH_FORMAT,
  type Frame,
  type InstanceParams,
  Lights,
  type Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';
import {
  arcPath,
  intents,
  LAND_Y,
  ROCK_H,
  SEA_Y,
  SIZE,
  squallTiles,
  type Tile,
  tileAt,
  tiles,
  type Unit,
  units,
  WATER_Y,
  wx,
  wz,
} from './board';
import { HEX, lin, lin3 } from './palette';
import { installPerf } from './perf';

/** Camera pitch below the horizon. 30° gives the classic 2:1 pixel-art diamond. */
const PITCH = (30 * Math.PI) / 180;
const YAW = Math.PI / 4;
const CAM_DIST = 40;
/** Screen margin around the island, as a fraction of its projected size. */
const MARGIN = 0.08;
const HOUSE_H = 0.5;
const ROOF_H = 0.34;
const TOP_SLAB = 0.1;

const params = new URLSearchParams(location.search);
const STILL = params.has('still');

export async function startDiorama(root: HTMLElement): Promise<void> {
  const ctx = await createGame({
    root,
    title: 'Squallwright render spike: 3D diorama',
    input: { bindings: {} },
    design: { width: 1280, height: 720 },
    post: {
      bloom: { enabled: true, intensity: 0.7, threshold: 1.0, knee: 0.35, scatter: 0.65 },
      mist: { enabled: false, density: 0 },
      godRays: { enabled: false, intensity: 0 },
      ao: { enabled: true, radius: 0.5, intensity: 0.9, bias: 0.03, power: 1.3 },
      vignette: { enabled: true, intensity: 0.35, radius: 0.6, softness: 0.6, color: [0, 0.01, 0.012] },
      grade: { enabled: true, tonemap: 'aces', exposure: 1.15, saturation: 1.05, contrast: 1.05 },
    },
  });
  if (!ctx) {
    installPerf('3d', null).error = 'webgpu-unavailable';
    return;
  }
  const { renderer, camera, surface } = ctx;
  const probe = installPerf('3d', renderer);

  // ── Retained core: Weather and Lightning draw inside the renderer's frame ─────────────────
  const core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT });
  renderer.core = core;

  // ── Camera: iso ortho fitted to the island per aspect ─────────────────────────────────────
  // setProjection is raw: unlike setPerspective it leaves the 2D preset's depth flags off.
  camera.depthTest = true;
  camera.depthWrite = true;
  camera.cull = true;
  // Screen units 0..1 over the canvas, so picking maps client px with the canvas rect alone.
  camera.screen.x = 0;
  camera.screen.y = 0;
  camera.screen.width = 1;
  camera.screen.height = 1;
  const target = [0, -0.4, 0];
  const eye = [
    target[0]! + Math.sin(YAW) * Math.cos(PITCH) * CAM_DIST,
    target[1]! + Math.sin(PITCH) * CAM_DIST,
    target[2]! + Math.cos(YAW) * Math.cos(PITCH) * CAM_DIST,
  ];
  camera.lookAt(eye, target);
  const proj = mat4.create();
  const fit = (aspect: number) => {
    const v = camera.view;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const x of [-SIZE / 2, SIZE / 2])
      for (const z of [-SIZE / 2, SIZE / 2])
        for (const y of [SEA_Y, 1.3]) {
          const vx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
          const vy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
          x0 = Math.min(x0, vx);
          x1 = Math.max(x1, vx);
          y0 = Math.min(y0, vy);
          y1 = Math.max(y1, vy);
        }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    let hw = ((x1 - x0) / 2) * (1 + MARGIN);
    let hh = ((y1 - y0) / 2) * (1 + MARGIN);
    if (hw / hh < aspect) hw = hh * aspect;
    else hh = hw / aspect;
    mat4.ortho(proj, cx - hw, cx + hw, cy - hh, cy + hh, 1, CAM_DIST * 2);
    camera.setProjection(proj);
  };
  surface.onResize(({ backbuffer }) => fit(backbuffer.width / Math.max(1, backbuffer.height)));
  fit(innerWidth / Math.max(1, innerHeight));

  // ── Materials: one lit white material, coloured by tint; one blend copy for see-through ───
  const solid = createStandardMaterial(renderer, {
    label: 'diorama-solid',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.88,
  });
  const glossy = createStandardMaterial(renderer, {
    label: 'diorama-water',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.25,
    metallic: 0.1,
  });
  const ghost = createStandardMaterial(renderer, {
    label: 'diorama-ghost',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.9,
    alphaMode: 'blend',
  });

  // ── Meshes ─────────────────────────────────────────────────────────────────────────────────
  const cube = renderer.createMesh({ ...box({ size: [1, 1, 1] }), label: 'cube' });
  const ball = renderer.createMesh({ ...icosphere({ radius: 0.5, subdivisions: 1 }), label: 'ball' });
  const rod = renderer.createMesh({
    ...cylinder({ radius: 0.5, height: 1, segments: 8, caps: true }),
    label: 'rod',
  });
  const roof = renderer.createMesh({
    ...extrude([-0.5, 0, 0.5, 0, 0, 1], { depth: 1 }),
    label: 'roof',
  });

  // ── The island: one column per tile (slate body + top slab) as two instance lists ─────────
  const bodies = renderer.createInstanceList(cube, solid, SIZE * SIZE * 2);
  const tops = renderer.createInstanceList(cube, solid, SIZE * SIZE);
  const water = renderer.createInstanceList(cube, glossy, SIZE * SIZE);
  const t = new Transform();
  const p: InstanceParams = { tint: lin(HEX.slate), castShadow: true, receiveShadow: true };
  const topTint = (tile: Tile) =>
    tile.kind === 'wet' ? lin(HEX.wet) : tile.kind === 'rock' ? lin(HEX.slate) : (tile.x + tile.z) % 2 ? lin(HEX.moss) : lin(HEX.mossHi);
  for (const tile of tiles) {
    if (tile.kind === 'chasm') continue;
    const x = wx(tile.x);
    const z = wz(tile.z);
    const ground = tile.kind === 'rock' ? tile.top - ROCK_H : tile.top;
    const bodyTop = (tile.kind === 'water' ? WATER_Y - 0.06 : ground - TOP_SLAB);
    t.setPosition(x, (SEA_Y + bodyTop) / 2, z).setScale(0.985, bodyTop - SEA_Y, 0.985);
    p.tint = lin('#4b5c5e');
    bodies.set(bodies.count, t, p);
    if (tile.kind === 'water') {
      t.setPosition(x, WATER_Y - 0.03, z).setScale(1, 0.06, 1);
      water.set(water.count, t, { tint: lin(HEX.tide), emissive: 0.18, receiveShadow: true, castShadow: false });
      continue;
    }
    t.setPosition(x, ground - TOP_SLAB / 2, z).setScale(0.95, TOP_SLAB, 0.95);
    p.tint = topTint(tile);
    tops.set(tops.count, t, p);
    if (tile.kind === 'rock') {
      t.setPosition(x, ground + ROCK_H / 2, z).setScale(0.62, ROCK_H, 0.55);
      p.tint = lin('#5d6a6c');
      bodies.set(bodies.count, t, p);
    }
  }
  const sea = new Transform().setPosition(0, SEA_Y - 0.05, 0).setScale(120, 0.1, 120);
  const seaP: InstanceParams = { tint: lin(HEX.deepSea), emissive: 1, receiveShadow: true, castShadow: false };

  // ── Houses: whitewash box, slate roof, lamp windows (emissive) and a lamp point light each ─
  const lights = new Lights();
  const AMBIENT = lin3('#7d98a6', 0.35);
  lights.sun.direction = [-0.38, -0.62, -0.68];
  const SUN = lin3('#b9cdd6', 1.1);
  lights.sun.color = [...SUN];
  lights.sun.shadow = { extent: 9, size: 1024 };
  interface House {
    tile: Tile;
    body: Transform;
    roof: Transform;
    windows: Transform[];
  }
  const houses: House[] = [];
  for (const tile of tiles) {
    if (tile.kind !== 'house') continue;
    const x = wx(tile.x);
    const z = wz(tile.z);
    const y = tile.top;
    const body = new Transform().setPosition(x, y + HOUSE_H / 2, z).setScale(0.62, HOUSE_H, 0.62);
    const r = new Transform().setPosition(x, y + HOUSE_H, z).setScale(0.78, ROOF_H, 0.74);
    r.setAxisAngle(0, 1, 0, Math.PI / 2);
    const windows = [
      new Transform().setPosition(x + 0.315, y + 0.25, z).setScale(0.02, 0.15, 0.13),
      new Transform().setPosition(x, y + 0.25, z + 0.315).setScale(0.13, 0.15, 0.02),
    ];
    houses.push({ tile, body, roof: r, windows });
    lights.points.push({
      position: [x + 0.7, y + 0.35, z + 0.7],
      color: lin3(HEX.lamp, 2.2),
      radius: 2.4,
    });
  }
  // The arc's light: index after the houses, colour set while the arc is live.
  const arcLight = { position: [0, 0.4, 0], color: [0, 0, 0], radius: 3.2 };
  lights.points.push(arcLight);

  // ── Units: wrights tall and vertical with one instrument; the Drowned low, wide, shelled ──
  interface Part {
    mesh: Mesh;
    t: Transform;
    p: InstanceParams;
  }
  const unitParts: Part[][] = [];
  const part = (mesh: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string, emissive = 0): Part => ({
    mesh,
    t: new Transform().setPosition(x, y, z).setScale(sx, sy, sz),
    p: { tint: lin(hex), emissive, castShadow: true, receiveShadow: true },
  });
  const buildUnit = (u: Unit): Part[] => {
    const tile = tileAt(u.x, u.z)!;
    const x = wx(u.x);
    const z = wz(u.z);
    const y = tile.top;
    switch (u.kind) {
      case 'wren':
        return [
          part(rod, x, y + 0.32, z, 0.24, 0.64, 0.24, HEX.wren),
          part(ball, x, y + 0.74, z, 0.2, 0.2, 0.2, HEX.bone),
          part(rod, x + 0.19, y + 0.42, z + 0.05, 0.035, 0.8, 0.035, HEX.outline),
          part(ball, x + 0.19, y + 0.86, z + 0.05, 0.11, 0.11, 0.11, HEX.charge, 5),
        ];
      case 'hesper':
        return [
          part(rod, x, y + 0.3, z, 0.26, 0.6, 0.26, '#6f8fa0'),
          part(ball, x, y + 0.7, z, 0.2, 0.2, 0.2, HEX.bone),
          part(ball, x + 0.2, y + 0.38, z + 0.12, 0.13, 0.16, 0.13, HEX.rime, 0.35),
        ];
      case 'beetle':
        return [
          part(ball, x, y + 0.12, z, 0.7, 0.26, 0.62, HEX.drownedBody),
          part(ball, x - 0.04, y + 0.2, z - 0.04, 0.62, 0.26, 0.52, HEX.bone),
          part(cube, x + 0.24, y + 0.14, z + 0.14, 0.05, 0.05, 0.05, HEX.drownedEye, 1.6),
          part(cube, x + 0.14, y + 0.14, z + 0.24, 0.05, 0.05, 0.05, HEX.drownedEye, 1.6),
        ];
      case 'shellback':
        return [
          part(ball, x, y + 0.16, z, 0.86, 0.34, 0.8, HEX.drownedBody),
          part(ball, x - 0.05, y + 0.28, z - 0.05, 0.8, 0.36, 0.7, HEX.bone),
          part(cube, x + 0.3, y + 0.18, z + 0.18, 0.06, 0.06, 0.06, HEX.drownedEye, 1.6),
          part(cube, x + 0.18, y + 0.18, z + 0.3, 0.06, 0.06, 0.06, HEX.drownedEye, 1.6),
        ];
    }
  };
  for (const u of units) unitParts.push(buildUnit(u));

  // ── Signal intent tiles and the hover highlight ───────────────────────────────────────────
  const intentT = intents.map(([ix, iz]) =>
    new Transform().setPosition(wx(ix), tileAt(ix, iz)!.top + 0.012, wz(iz)).setScale(0.9, 0.02, 0.9),
  );
  const intentP: InstanceParams = { tint: lin(HEX.signal), emissive: 0.7, castShadow: false };
  const hoverT = new Transform();
  const hoverP: InstanceParams = { tint: lin(HEX.bone, 0.45), emissive: 0.25, castShadow: false };
  let hover: Tile | null = null;

  // ── Weather (engine rain), anchored on the board: the eye is 40 units away under ortho ────
  const weather = new Weather(core, {
    layers: [
      { shape: 'streak', count: 2600, radius: 10, height: 14, speed: 13, windFactor: 0.3, length: 0.6, width: 0.018, color: lin3(HEX.gale), alpha: 0.3 },
      { shape: 'splash', count: 220, radius: 4.6, height: 1, speed: 2.5, length: 0.16, color: lin3(HEX.gale), alpha: 0.5 },
    ],
    wind: [2.2, -1.0],
    occlusionHeight: SEA_Y,
    nearFade: 0,
    light: 0.75,
  });
  weather.anchor = [0, 0, 0];
  // Occlusion map: the tile tops, so splashes land on the blocks (rgba8 decoded to heights).
  const occ = renderer.device.createTexture({
    size: [SIZE, SIZE],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    label: 'weather-occlusion',
  });
  const OCC_SCALE = 4;
  const occData = new Uint8Array(SIZE * SIZE * 4);
  for (const tile of tiles) {
    const v = Math.round(((tile.top - SEA_Y) / OCC_SCALE) * 255);
    occData.fill(Math.max(0, Math.min(255, v)), (tile.z * SIZE + tile.x) * 4, (tile.z * SIZE + tile.x) * 4 + 4);
  }
  renderer.device.queue.writeTexture({ texture: occ }, occData, { bytesPerRow: SIZE * 4 }, [SIZE, SIZE]);
  weather.setOcclusionMap({
    texture: occ,
    origin: [-SIZE / 2, -SIZE / 2],
    size: [SIZE, SIZE],
    decode: { scale: OCC_SCALE, offset: SEA_Y },
  });

  // ── Lightning: the engine's sky-to-ground strike, on the squall tiles in turn ─────────────
  const lightning = new Lightning(core, {
    color: lin3(HEX.charge, 4.5),
    width: 0.22,
    height: 16,
    growTime: 0.08,
    fadeTime: 0.45,
  });

  // ── Charge arc: tile to tile (the engine bolt is vertical only), instanced thin boxes ─────
  const ARC_SEGS = 10;
  const arcList = renderer.createInstanceList(cube, solid, arcPath.length * ARC_SEGS * 2);
  const arcP: InstanceParams = { tint: lin(HEX.charge), emissive: 7, castShadow: false };
  const arcT = new Transform();
  let seed = 1;
  /** Deterministic jitter (no Math.random in the spike either). */
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pts: number[] = [];
  const rejag = () => {
    arcList.clear();
    pts.length = 0;
    for (let i = 0; i < arcPath.length; i++) {
      const [ax, az] = arcPath[i]!;
      const a = tileAt(ax, az)!;
      const ay = Math.max(a.top, WATER_Y) + 0.5;
      if (i === 0) pts.push(wx(ax), ay, wz(az));
      if (i === arcPath.length - 1) break;
      const [bx, bz] = arcPath[i + 1]!;
      const b = tileAt(bx, bz)!;
      const by = Math.max(b.top, WATER_Y) + 0.5;
      for (let s = 1; s <= ARC_SEGS; s++) {
        const k = s / ARC_SEGS;
        const j = s === ARC_SEGS ? 0 : 0.16;
        pts.push(
          wx(ax) + (wx(bx) - wx(ax)) * k + (rnd() - 0.5) * j,
          ay + (by - ay) * k + Math.sin(k * Math.PI) * 0.25 + (rnd() - 0.5) * j,
          wz(az) + (wz(bz) - wz(az)) * k + (rnd() - 0.5) * j,
        );
      }
    }
    for (let i = 0; i + 5 < pts.length; i += 3) {
      const x0 = pts[i]!;
      const y0 = pts[i + 1]!;
      const z0 = pts[i + 2]!;
      const dx = pts[i + 3]! - x0;
      const dy = pts[i + 4]! - y0;
      const dz = pts[i + 5]! - z0;
      const len = Math.hypot(dx, dy, dz);
      // Rotate +x onto the segment: axis = x × d, angle = acos(d.x).
      const ax = 0;
      const ay = -dz;
      const az = dy;
      const al = Math.hypot(ay, az) || 1;
      arcT.setPosition(x0 + dx / 2, y0 + dy / 2, z0 + dz / 2);
      arcT.setAxisAngle(ax, ay / al, az / al, Math.acos(Math.max(-1, Math.min(1, dx / len))));
      arcT.setScale(len + 0.02, 0.035, 0.035);
      arcList.set(arcList.count, arcT, arcP);
    }
  };

  // ── Picking: ray vs column boxes, units first; nearest projected centre as the fallback ──
  const ray = createRay();
  const slab = (o: ArrayLike<number>, d: ArrayLike<number>, min: number[], max: number[]): number => {
    let t0 = -Infinity;
    let t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]!) < 1e-9) {
        if (o[k]! < min[k]! || o[k]! > max[k]!) return Infinity;
        continue;
      }
      let a = (min[k]! - o[k]!) / d[k]!;
      let b = (max[k]! - o[k]!) / d[k]!;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
    }
    return t1 >= t0 && t1 >= 0 ? t0 : Infinity;
  };
  /** Pick box top: a house's roof blocks the tiles behind it, except while seeing through. */
  const colTop = (tile: Tile) =>
    tile.kind === 'house' && !seeThrough ? tile.top + HOUSE_H + ROOF_H : tile.kind === 'water' ? WATER_Y : tile.kind === 'chasm' ? LAND_Y : tile.top;
  /** Pick box bottom: a chasm is picked by a lid at land height, not down at the sea. */
  const colBottom = (tile: Tile) => (tile.kind === 'chasm' ? LAND_Y - 0.02 : SEA_Y);
  /** The point a tile's centre is drawn at (its top; a chasm's lid). */
  const centreY = (tile: Tile) => (tile.kind === 'chasm' ? LAND_Y : Math.max(tile.top, WATER_Y));
  const toScreen = (cx: number, cy: number): [number, number] | null => {
    const r = surface.canvas.getBoundingClientRect();
    if (r.width === 0) return null;
    return [(cx - r.left) / r.width, (cy - r.top) / r.height];
  };
  const pt = { x: 0, y: 0, z: 0 };
  const tileCentreClient = (x: number, z: number) => {
    const tile = tileAt(x, z)!;
    camera.worldToScreen(wx(x), centreY(tile), wz(z), pt);
    const r = surface.canvas.getBoundingClientRect();
    return { x: r.left + pt.x * r.width, y: r.top + pt.y * r.height };
  };
  /** The tile under a client point, or null off the board. `how` says which rule decided. */
  const pick = (cx: number, cy: number): { tile: Tile; how: 'unit' | 'column' | 'nearest' } | null => {
    const s = toScreen(cx, cy);
    if (!s || !screenRay(camera as Camera, s[0], s[1], ray)) return null;
    const o = ray.origin;
    const d = ray.dir;
    let best = Infinity;
    let bestTile: Tile | null = null;
    // Units first (their silhouette box); faded units while seeing through don't catch taps.
    for (const u of seeThrough ? [] : units) {
      const tile = tileAt(u.x, u.z)!;
      const tall = u.kind === 'wren' || u.kind === 'hesper';
      const r = tall ? 0.22 : 0.36;
      const h = tall ? 0.95 : 0.42;
      const tt = slab(o, d, [wx(u.x) - r, tile.top, wz(u.z) - r], [wx(u.x) + r, tile.top + h, wz(u.z) + r]);
      if (tt < best) {
        best = tt;
        bestTile = tile;
      }
    }
    if (bestTile) return { tile: bestTile, how: 'unit' };
    for (const tile of tiles) {
      const x = wx(tile.x);
      const z = wz(tile.z);
      const tt = slab(o, d, [x - 0.5, colBottom(tile), z - 0.5], [x + 0.5, colTop(tile), z + 0.5]);
      if (tt < best) {
        best = tt;
        bestTile = tile;
      }
    }
    if (bestTile) return { tile: bestTile, how: 'column' };
    // Off the island: the nearest tile centre within 44 css px (a forgiving tap at the edge).
    let bd = 44 * 44;
    for (const tile of tiles) {
      const c = tileCentreClient(tile.x, tile.z);
      const dd = (c.x - cx) ** 2 + (c.y - cy) ** 2;
      if (dd < bd) {
        bd = dd;
        bestTile = tile;
      }
    }
    return bestTile ? { tile: bestTile, how: 'nearest' } : null;
  };

  // ── Input: hover follows the pointer; hold (300 ms) fades houses and units ────────────────
  let seeThrough = params.has('see');
  let holdTimer = 0;
  const canvas = surface.canvas;
  canvas.addEventListener('pointermove', (e) => {
    hover = pick(e.clientX, e.clientY)?.tile ?? null;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
  });
  canvas.addEventListener('pointerdown', (e) => {
    hover = pick(e.clientX, e.clientY)?.tile ?? null;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      seeThrough = true;
    }, 300);
  });
  const release = () => {
    clearTimeout(holdTimer);
    if (!params.has('see')) seeThrough = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ── Update ─────────────────────────────────────────────────────────────────────────────────
  let time = 0;
  let nextStrike = STILL ? Infinity : 0.6;
  let strikeIndex = 0;
  let rejagIn = 0;
  const ARC_PERIOD = 2.4;
  const ARC_ON = 0.7;
  let arcLive = false;
  let arcHold = params.has('arc');
  ctx.hooks.update = (dt) => {
    if (!STILL) time += dt;
    weather.update(STILL ? 0 : dt);
    nextStrike -= dt;
    if (nextStrike <= 0) {
      const [sx, sz] = squallTiles[strikeIndex++ % squallTiles.length]!;
      const tile = tileAt(sx, sz)!;
      lightning.strike(wx(sx), tile.top, wz(sz), strikeIndex);
      nextStrike = STILL ? Infinity : 1.6;
    }
    lightning.update(dt);
    const phase = STILL || arcHold ? 0.1 : time % ARC_PERIOD;
    arcLive = phase < ARC_ON;
    if (arcLive) {
      rejagIn -= dt;
      if (rejagIn <= 0 || arcList.count === 0) {
        rejag();
        rejagIn = 0.06;
      }
      const k = 1 - phase / ARC_ON;
      const mid = pts.length >> 1;
      const i3 = mid - (mid % 3);
      arcLight.position = [pts[i3]!, pts[i3 + 1]!, pts[i3 + 2]!];
      arcLight.color = lin3(HEX.charge, 3 * (0.4 + 0.6 * k));
    } else arcLight.color = [0, 0, 0];
    const f = lightning.flash;
    lights.ambient.set([AMBIENT[0] * (1 + 4 * f), AMBIENT[1] * (1 + 4 * f), AMBIENT[2] * (1 + 4 * f)]);
    lights.sun.color = [SUN[0] * (1 + 2.5 * f), SUN[1] * (1 + 2.5 * f), SUN[2] * (1 + 2.5 * f)];
    intentP.emissive = 0.55 + 0.25 * Math.sin(time * 4);
  };

  // ── Render ─────────────────────────────────────────────────────────────────────────────────
  const ghostTint = (tint: ArrayLike<number>, a: number): number[] => [tint[0]!, tint[1]!, tint[2]!, a];
  const scene: Scene<unknown, Frame, Camera> = {
    render(frame) {
      const deep = lin(HEX.deepSea);
      frame.clear(deep[0], deep[1], deep[2]);
      frame.lights = lights;
      frame.mesh(cube, glossy, sea, seaP);
      frame.list(bodies);
      frame.list(tops);
      frame.list(water);
      for (const it of intentT) frame.mesh(cube, solid, it, intentP);
      const houseMat = seeThrough ? ghost : solid;
      for (const h of houses) {
        const wp: InstanceParams = { tint: seeThrough ? [0.8, 0.78, 0.72, 0.22] : lin(HEX.whitewash), castShadow: !seeThrough };
        frame.mesh(cube, houseMat, h.body, wp);
        frame.mesh(roof, houseMat, h.roof, { tint: seeThrough ? [0.06, 0.08, 0.1, 0.22] : lin(HEX.roof), castShadow: !seeThrough });
        if (!seeThrough) for (const w of h.windows) frame.mesh(cube, solid, w, { tint: lin(HEX.lamp), emissive: 3.2, castShadow: false });
      }
      for (const parts of unitParts) {
        for (const pp of parts) {
          if (seeThrough) frame.mesh(pp.mesh, ghost, pp.t, { ...pp.p, tint: ghostTint(pp.p.tint!, 0.4), castShadow: false });
          else frame.mesh(pp.mesh, solid, pp.t, pp.p);
        }
      }
      if (hover) {
        const y = centreY(hover);
        hoverT.setPosition(wx(hover.x), y + 0.02, wz(hover.z)).setScale(0.96, 0.03, 0.96);
        frame.mesh(cube, ghost, hoverT, hoverP);
      }
      if (arcLive) frame.list(arcList);
    },
  };
  ctx.stack.push(scene);
  ctx.loop.start();

  Object.assign(probe, {
    pick: (cx: number, cy: number) => {
      const r = pick(cx, cy);
      return r ? { x: r.tile.x, z: r.tile.z, how: r.how } : null;
    },
    tileClient: tileCentreClient,
    unitClient: (i: number) => {
      const u = units[i]!;
      const tile = tileAt(u.x, u.z)!;
      camera.worldToScreen(wx(u.x), tile.top + 0.3, wz(u.z), pt);
      const r = surface.canvas.getBoundingClientRect();
      return { x: r.left + pt.x * r.width, y: r.top + pt.y * r.height };
    },
    setHover: (x: number, z: number) => {
      hover = tileAt(x, z) ?? null;
    },
    setSeeThrough: (on: boolean) => {
      seeThrough = on;
    },
    stats: () => ({ ...renderer.stats }),
    strike: () => {
      nextStrike = 0;
    },
    setArcHold: (on: boolean) => {
      arcHold = on;
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(() => (probe.ready = true)));
}
