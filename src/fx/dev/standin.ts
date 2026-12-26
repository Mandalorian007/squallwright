/**
 * A minimal stand-in for the board's `RenderLayer` (C11), for the fx dev scene only, until the
 * board lane merges. It draws the render spike's diorama from a GameState (tiles, houses with
 * lamps, plain unit shapes, the sea) with the spike's camera, lights and world layout, and
 * answers `toScreen`. Picking, selection, previews and see-through are no-ops. Never shipped:
 * only src/scenes/dev/fx.ts imports it.
 */
import { mat4 } from '@thunderclap-engine/engine/core';
import { box, cylinder, extrude, icosphere } from '@thunderclap-engine/engine/geom';
import {
  createStandardMaterial,
  type Frame,
  type InstanceList,
  type InstanceParams,
  Lights,
  type Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { RenderLayer } from '../../game/view';
import type { BattleState, GameState, Unit } from '../../rules/types';
import { retainedCore } from '../index';
import { LAND_Y, MOUNTAIN_H, ROCK_H, SEA_Y, WATER_Y } from '../space';

const PITCH = (30 * Math.PI) / 180;
const YAW = Math.PI / 4;
const CAM_DIST = 40;
const MARGIN = 0.08;
const HOUSE_H = 0.5;
const ROOF_H = 0.34;
const TOP_SLAB = 0.1;

const HEX = {
  ...PALETTE,
  mossHi: '#6f8c64',
  wet: '#46624f',
  roof: '#46525c',
  ice: '#c4e6f3',
  // calm15: the units14 Drowned violet (units/colors.ts); the old #22302f sank into the ground.
  drownedBody: '#ab98cf',
  drownedEye: '#f4dcff',
  wren: '#3d5a6e',
  osric: '#7a6a4f',
  hesper: '#6f8fa0',
};

function lin(hex: string, a = 1): [number, number, number, number] {
  const c = linearRgb(hex);
  return [c.r, c.g, c.b, a];
}
function lin3(hex: string, k = 1): [number, number, number] {
  const c = linearRgb(hex);
  return [c.r * k, c.g * k, c.b * k];
}

export interface StandIn extends RenderLayer {
  /** The world height of a tile's visible top (the optional fx extension, space.ts). */
  tileTop(x: number, y: number): number;
  /** Keep the board clear of a panel: the share of the canvas covered on the right and bottom. */
  setInset(right: number, bottom: number): void;
}

export function createStandIn(ctx: SwCtx): StandIn {
  const { renderer, camera, surface } = ctx;
  retainedCore(renderer);

  camera.depthTest = true;
  camera.depthWrite = true;
  camera.cull = true;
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
  let W = 8;
  let H = 8;
  let insetR = 0;
  let insetB = 0;
  const fitCamera = () => {
    const aspect = surface.canvas.clientWidth / Math.max(1, surface.canvas.clientHeight);
    const v = camera.view;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const x of [-W / 2, W / 2])
      for (const z of [-H / 2, H / 2])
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
    // Fit into the part of the canvas the dev panel leaves free (right or bottom inset).
    const fx = 1 - insetR;
    const fy = 1 - insetB;
    const sub = (aspect * fx) / fy;
    if (hw / hh < sub) hw = hh * sub;
    else hh = hw / sub;
    const left = cx - hw;
    const top = cy + hh;
    mat4.ortho(proj, left, left + (2 * hw) / fx, top - (2 * hh) / fy, top, 1, CAM_DIST * 2);
    camera.setProjection(proj);
  };
  const offResize = surface.onResize(() => fitCamera());
  fitCamera();

  const solid = createStandardMaterial(renderer, {
    label: 'standin-solid',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.88,
  });
  const glossy = createStandardMaterial(renderer, {
    label: 'standin-water',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.25,
    metallic: 0.1,
  });
  const cube = renderer.createMesh({ ...box({ size: [1, 1, 1] }), label: 'standin-cube' });
  const ball = renderer.createMesh({
    ...icosphere({ radius: 0.5, subdivisions: 1 }),
    label: 'standin-ball',
  });
  const rod = renderer.createMesh({
    ...cylinder({ radius: 0.5, height: 1, segments: 8, caps: true }),
    label: 'standin-rod',
  });
  const roof = renderer.createMesh({
    ...extrude([-0.5, 0, 0.5, 0, 0, 1], { depth: 1 }),
    label: 'standin-roof',
  });

  const lists: { mesh: Mesh; list: InstanceList }[] = [
    { mesh: cube, list: renderer.createInstanceList(cube, solid, 900) },
    { mesh: cube, list: renderer.createInstanceList(cube, glossy, 300) },
    { mesh: ball, list: renderer.createInstanceList(ball, solid, 200) },
    { mesh: rod, list: renderer.createInstanceList(rod, solid, 200) },
    { mesh: roof, list: renderer.createInstanceList(roof, solid, 64) },
  ];
  const [cubes, waters, balls, rods, roofs] = lists.map((l) => l.list) as [
    InstanceList,
    InstanceList,
    InstanceList,
    InstanceList,
    InstanceList,
  ];
  const sea = new Transform().setPosition(0, SEA_Y - 0.05, 0).setScale(120, 0.1, 120);
  const seaP: InstanceParams = {
    tint: lin(HEX.deepSea),
    emissive: 1,
    receiveShadow: true,
    castShadow: false,
  };

  const lights = new Lights();
  lights.ambient.set(lin3('#7d98a6', 0.35));
  lights.sun.direction = [-0.38, -0.62, -0.68];
  lights.sun.color = lin3('#b9cdd6', 1.1);
  lights.sun.shadow = { extent: 9, size: 1024 };

  let battle: BattleState | null = null;
  const t = new Transform();
  const p: InstanceParams = { tint: [1, 1, 1, 1], castShadow: true, receiveShadow: true };
  const put = (
    list: InstanceList,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    emissive = 0,
    yaw = 0,
  ) => {
    t.setPosition(x, y, z).setScale(sx, sy, sz);
    if (yaw) t.setAxisAngle(0, 1, 0, yaw);
    else t.setQuaternion(0, 0, 0, 1);
    p.tint = lin(hex);
    p.emissive = emissive;
    list.set(list.count, t, p);
  };

  const wx = (x: number) => x - W / 2 + 0.5;
  const wz = (y: number) => y - H / 2 + 0.5;
  const tileTop = (x: number, y: number): number => {
    const tile = battle?.tiles[y * W + x];
    if (!tile) return LAND_Y;
    if (tile.kind === 'water') return WATER_Y;
    if (tile.kind === 'rock') return LAND_Y + ROCK_H;
    if (tile.kind === 'mountain') return LAND_Y + MOUNTAIN_H;
    return LAND_Y;
  };
  const standY = (x: number, y: number): number =>
    battle?.tiles[y * W + x]?.kind === 'water' ? WATER_Y : LAND_Y;

  function drawUnit(u: Unit): void {
    const big = u.size === 2;
    const x = big ? wx(u.x + 0.5) : wx(u.x);
    const z = big ? wz(u.y + 0.5) : wz(u.y);
    const y = standY(u.x, u.y);
    switch (u.def) {
      case 'wren':
        put(rods, x, y + 0.32, z, 0.24, 0.64, 0.24, HEX.wren);
        put(balls, x, y + 0.74, z, 0.2, 0.2, 0.2, HEX.bone);
        put(rods, x + 0.19, y + 0.42, z + 0.05, 0.035, 0.8, 0.035, HEX.outline);
        put(balls, x + 0.19, y + 0.86, z + 0.05, 0.11, 0.11, 0.11, HEX.charge, 5);
        return;
      case 'osric':
        put(rods, x, y + 0.3, z, 0.28, 0.6, 0.28, HEX.osric);
        put(balls, x, y + 0.72, z, 0.2, 0.2, 0.2, HEX.bone);
        put(cubes, x + 0.18, y + 0.45, z, 0.06, 0.06, 0.5, HEX.whitewash);
        return;
      case 'hesper':
        put(rods, x, y + 0.3, z, 0.26, 0.6, 0.26, HEX.hesper);
        put(balls, x, y + 0.7, z, 0.2, 0.2, 0.2, HEX.bone);
        put(balls, x + 0.2, y + 0.38, z + 0.12, 0.13, 0.16, 0.13, HEX.rime, 0.35);
        return;
      case 'maelstrom':
      case 'engine': {
        if (u.phase === 2) {
          put(rods, x, y + 0.25, z, 1.4, 0.5, 1.4, HEX.slate);
          put(rods, x, y + 0.6, z, 0.9, 0.3, 0.9, HEX.drownedBody);
          put(balls, x, y + 0.85, z, 0.4, 0.4, 0.4, HEX.bone);
        } else {
          put(rods, x, y + 0.04, z, 1.7, 0.08, 1.7, HEX.drownedBody);
          put(rods, x, y + 0.06, z, 1.1, 0.08, 1.1, HEX.tide);
          put(rods, x, y + 0.08, z, 0.45, 0.08, 0.45, HEX.outline);
        }
        return;
      }
      default: {
        // The Drowned: low, wide, shelled, two drowned-eye points.
        const s =
          u.def === 'shellback' ? 1.2 : u.def === 'siphon' ? 0.8 : u.def === 'spitter' ? 0.9 : 1;
        const lift = u.def === 'siphon' ? 0.35 : 0;
        put(balls, x, y + 0.12 * s + lift, z, 0.7 * s, 0.26 * s, 0.62 * s, HEX.drownedBody);
        put(balls, x - 0.04, y + 0.2 * s + lift, z - 0.04, 0.62 * s, 0.26 * s, 0.52 * s, HEX.bone);
        put(
          cubes,
          x + 0.24 * s,
          y + 0.14 * s + lift,
          z + 0.14 * s,
          0.05,
          0.05,
          0.05,
          HEX.drownedEye,
          1.6,
        );
        put(
          cubes,
          x + 0.14 * s,
          y + 0.14 * s + lift,
          z + 0.24 * s,
          0.05,
          0.05,
          0.05,
          HEX.drownedEye,
          1.6,
        );
        if (u.def === 'siphon' && u.charge > 0)
          put(balls, x, y + 0.5, z, 0.12, 0.12, 0.12, HEX.charge, 1.5 + u.charge * 2);
      }
    }
  }

  function rebuild(): void {
    for (const l of lists) l.list.clear();
    lights.points.length = 0;
    const b = battle;
    if (!b) return;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const tile = b.tiles[y * W + x]!;
        if (tile.kind === 'chasm') continue;
        const cx = wx(x);
        const cz = wz(y);
        const ground = LAND_Y;
        const bodyTop = tile.kind === 'water' ? WATER_Y - 0.06 : ground - TOP_SLAB;
        put(cubes, cx, (SEA_Y + bodyTop) / 2, cz, 0.985, bodyTop - SEA_Y, 0.985, '#4b5c5e');
        if (tile.kind === 'water') {
          t.setPosition(cx, WATER_Y - 0.03, cz)
            .setScale(1, 0.06, 1)
            .setQuaternion(0, 0, 0, 1);
          waters.set(waters.count, t, {
            tint: lin(HEX.tide),
            emissive: 0.18,
            receiveShadow: true,
            castShadow: false,
          });
          continue;
        }
        const top =
          tile.kind === 'ice'
            ? HEX.ice
            : tile.kind === 'rock' || tile.kind === 'mountain'
              ? HEX.slate
              : (x + y) % 2
                ? HEX.moss
                : HEX.mossHi;
        put(cubes, cx, ground - TOP_SLAB / 2, cz, 0.95, TOP_SLAB, 0.95, top);
        if (tile.kind === 'rock' || tile.kind === 'mountain') {
          const h = tile.kind === 'rock' ? ROCK_H : MOUNTAIN_H;
          put(cubes, cx, ground + h / 2, cz, 0.62, h, 0.55, '#5d6a6c');
        }
        if (tile.kind === 'house') {
          put(cubes, cx, ground + HOUSE_H / 2, cz, 0.62, HOUSE_H, 0.62, HEX.whitewash);
          put(roofs, cx, ground + HOUSE_H, cz, 0.78, ROOF_H, 0.74, HEX.roof, 0, Math.PI / 2);
          put(cubes, cx + 0.315, ground + 0.25, cz, 0.02, 0.15, 0.13, HEX.lamp, 3.2);
          put(cubes, cx, ground + 0.25, cz + 0.315, 0.13, 0.15, 0.02, HEX.lamp, 3.2);
          if (lights.points.length < 10)
            lights.points.push({
              position: [cx + 0.7, ground + 0.35, cz + 0.7],
              color: lin3(HEX.lamp, 2.2),
              radius: 2.4,
            });
        }
      }
    // Spawn marks: signal rings on the water (hidden ones are not drawn).
    for (const s of b.spawns) {
      if (s.hidden) continue;
      put(cubes, wx(s.x), standY(s.x, s.y) + 0.012, wz(s.y), 0.6, 0.02, 0.6, HEX.signal, 0.6);
    }
    for (const u of b.units) drawUnit(u);
  }

  const pt = { x: 0, y: 0, z: 0 };
  const clear = linearRgb(HEX.deepSea);
  const core = retainedCore(renderer);

  return {
    core,
    // The stand-in has a fixed camera; the board lane's render layer provides the real one.
    camera: { zoom: 1, focus() {}, panBy() {}, zoomAt() {} },
    tileTop,
    setInset(right: number, bottom: number) {
      insetR = Math.min(0.6, Math.max(0, right));
      insetB = Math.min(0.6, Math.max(0, bottom));
      fitCamera();
    },
    sync(state: GameState) {
      battle = state.battle;
      if (battle && (battle.width !== W || battle.height !== H)) {
        W = battle.width;
        H = battle.height;
        fitCamera();
      }
      rebuild();
    },
    play() {
      return 0;
    },
    update() {},
    render(frame: Frame, _alpha: number) {
      frame.clear(clear.r, clear.g, clear.b);
      frame.lights = lights;
      frame.mesh(cube, glossy, sea, seaP);
      for (const l of lists) if (l.list.count > 0) frame.list(l.list);
    },
    pick() {
      return null;
    },
    select() {},
    hover() {},
    showPreview() {},
    setSeeThrough() {},
    toScreen(x: number, y: number, height = 0) {
      camera.worldToScreen(wx(x), standY(x, y) + height, wz(y), pt);
      const c = surface.canvas;
      return { px: pt.x * c.clientWidth, py: pt.y * c.clientHeight };
    },
    dispose() {
      offResize();
      for (const l of lists) l.list.destroy();
    },
  };
}
