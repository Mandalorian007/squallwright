/**
 * `?scene=units`: the unit gallery. Every wright and Drowned on a slate tile of a full 8 × 8
 * board, under the board's lighting and camera, so each one is seen at the size it plays at
 * (a tile is about 45–60 px wide on a phone in landscape).
 *
 * Buttons: turntable, silhouette (solid black on deep sea), close (one unit fills the view,
 * Next picks which), and the eight poses. In board view a pose button poses every unit; in
 * close view only the one in focus.
 *
 * The region bosses stand on the bottom rows: the Dredger, the Anchor (2 × 2) and the Choir, three
 * singers in a row that sway together (`wounded` toggles their half-HP look).
 *
 * Query (for screenshots): `&sil=1`, `&close=<kind>`, `&pose=<pose>`, `&spin=0`.
 * Probe: `window.__swUnits` (ready, drawCalls, unitDraws, triangles, units).
 */
import { mat4, type Scene } from '@thunderclap-engine/engine/core';
import { box } from '@thunderclap-engine/engine/geom';
import { neutralPostSettings } from '@thunderclap-engine/engine/post';
import {
  type Camera,
  createStandardMaterial,
  type Frame,
  type InstanceParams,
  Lights,
  Transform,
} from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import { lin4, UNIT_HEX } from '../../render/units/colors';
import {
  createUnitModels,
  facingOf,
  isBigKind,
  UNIT_KINDS,
  UNIT_POSES,
  type UnitKind,
  type UnitPose,
} from '../../render/units/index';

const SIZE = 8;
const PITCH = (30 * Math.PI) / 180;
const YAW = Math.PI / 4;
const CAM_DIST = 40;
const MARGIN = 0.06;
const SEA_Y = -0.7;
const wx = (x: number) => x - SIZE / 2 + 0.5;

/**
 * Where each unit stands (tile x, z); a 2 × 2's is the corner of its footprint. A kind left out
 * (a new Drowned) stands on the spare row 6, in kind order.
 */
const SPOTS: Partial<Record<UnitKind, [number, number]>> = {
  wren: [1, 0],
  osric: [3, 0],
  hesper: [5, 0],
  beetle: [1, 2],
  spitter: [3, 2],
  shellback: [5, 2],
  siphon: [7, 2],
  tidecaller: [7, 0],
  maelstrom: [5, 4],
  dredger: [0, 4],
  anchor: [2, 4],
  singer: [1, 7],
};
/** The rest of the Choir: two more singers beside the first (they sway in step). */
const CHOIR: readonly (readonly [string, number, number])[] = [
  ['singer-2', 3, 7],
  ['singer-3', 5, 7],
];

const lin3 = (hex: string, k = 1): [number, number, number] => {
  const c = linearRgb(hex);
  return [c.r * k, c.g * k, c.b * k];
};

function tintLight(out: number[], c: readonly number[], k: number): void {
  out[0] = c[0]! * k;
  out[1] = c[1]! * k;
  out[2] = c[2]! * k;
}

const CSS = `
.sw-units { position: absolute; inset: 0; pointer-events: none; font-family: system-ui, sans-serif; }
.sw-units__bar { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-wrap: wrap;
  justify-content: center; gap: 4px; padding: 4px; pointer-events: auto;
  background: linear-gradient(transparent, ${PALETTE.deepSea}cc 40%); }
.sw-units__bar button { min-width: 44px; min-height: 44px; padding: 0 8px; font: 600 13px system-ui, sans-serif;
  color: ${PALETTE.bone}; background: ${PALETTE.slate}; border: 1px solid ${PALETTE.outline}; border-radius: 3px; }
.sw-units__bar button[aria-pressed='true'] { color: ${PALETTE.outline}; background: ${PALETTE.bone}; }
.sw-units__bar .sw-units__gap { width: 8px; }
.sw-units__info { position: absolute; left: 8px; top: 6px; margin: 0; font: 12px ui-monospace, monospace;
  color: ${PALETTE.bone}; opacity: 0.8; white-space: pre; }
.sw-units__name { position: absolute; right: 10px; top: 6px; margin: 0; font: 700 16px system-ui, sans-serif;
  color: ${PALETTE.bone}; text-transform: capitalize; }
`;

interface UnitsProbe {
  ready: boolean;
  drawCalls: number;
  unitDraws: number;
  triangles: number;
  frameMs: number;
}

export default function unitsGallery(
  ctx: SwCtx,
  _routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  const { renderer, camera, surface } = ctx;
  const sea = linearRgb(PALETTE.deepSea);
  const q = new URLSearchParams(location.search);
  const units = createUnitModels(renderer);
  const probe: UnitsProbe & { units: typeof units } = {
    ready: false,
    drawCalls: 0,
    unitDraws: 0,
    triangles: 0,
    frameMs: 0,
    units,
  };

  // ── Board ───────────────────────────────────────────────────────────────────────────────────
  const solid = createStandardMaterial(renderer, {
    label: 'gallery-slate',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.75,
  });
  const cube = renderer.createMesh({ ...box({ size: [1, 1, 1] }), label: 'gallery-cube' });
  const tiles = renderer.createInstanceList(cube, solid, SIZE * SIZE * 2 + 1);
  const t = new Transform();
  const tp: InstanceParams = { tint: lin4('#38474a'), castShadow: true, receiveShadow: true };
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE; z++) {
      t.setPosition(wx(x), (SEA_Y - 0.1) / 2, wx(z)).setScale(0.985, -0.1 - SEA_Y, 0.985);
      tp.tint = lin4('#1f2a2b');
      tiles.set(tiles.count, t, tp);
      t.setPosition(wx(x), -0.05, wx(z)).setScale(0.95, 0.1, 0.95);
      tp.tint = lin4((x + z) % 2 ? '#4b5b59' : '#3c4b4b');
      tiles.set(tiles.count, t, tp);
    }
  }
  t.setPosition(0, SEA_Y - 0.05, 0).setScale(120, 0.1, 120);
  tiles.set(tiles.count, t, { tint: lin4(PALETTE.deepSea), emissive: 0.6, castShadow: false });

  // ── Units ───────────────────────────────────────────────────────────────────────────────────
  let spare = 0;
  const centre = (k: UnitKind): [number, number] => {
    const [x, z] = SPOTS[k] ?? [spare++ % SIZE, 6];
    return isBigKind(k) ? [wx(x) + 0.5, wx(z) + 0.5] : [wx(x), wx(z)];
  };
  for (const k of UNIT_KINDS) {
    units.add(k, k);
    const [x, z] = centre(k);
    units.place(k, x, 0, z, Number(q.get('yaw') ?? facingOf('S')));
  }
  for (const [id, x, z] of CHOIR) {
    units.add(id, 'singer');
    units.place(id, wx(x), 0, wx(z), Number(q.get('yaw') ?? facingOf('S')));
  }

  // ── Lights: D-010's dark wet slate under a cold sun ────────────────────────────────────────
  const lights = new Lights();
  const AMBIENT = lin3('#7d98a6', 0.45);
  const SUN = lin3('#b9cdd6', 1.05);
  lights.ambient.set(AMBIENT);
  lights.sun.direction = [-0.38, -0.62, -0.68];
  lights.sun.color = [...SUN];
  lights.sun.shadow = { extent: 7, size: 1024 };
  const lantern = { position: [0, 0, 0], color: [0, 0, 0], radius: 2.2 };
  const rod = { position: [0, 0, 0], color: [0, 0, 0], radius: 1.8 };
  const fed = { position: [0, 0, 0], color: [0, 0, 0], radius: 1.4 };
  lights.points.push(lantern, rod, fed);
  const RIME = lin3(PALETTE.rime);
  const CHARGE = lin3(PALETTE.charge);
  const EYE = lin3(UNIT_HEX.drownedEye);
  const BLACK = [0, 0, 0];

  // ── Camera: the board's 3D iso ortho, fitted to the board or to one unit ──────────────────
  camera.depthTest = true;
  camera.depthWrite = true;
  camera.cull = true;
  camera.screen.x = 0;
  camera.screen.y = 0;
  camera.screen.width = 1;
  camera.screen.height = 1;
  const eye = [
    Math.sin(YAW) * Math.cos(PITCH) * CAM_DIST,
    Math.sin(PITCH) * CAM_DIST,
    Math.cos(YAW) * Math.cos(PITCH) * CAM_DIST,
  ];
  camera.lookAt(eye, [0, 0, 0]);
  const proj = mat4.create();
  let focus: UnitKind | null = null;
  const BAR_PX = 104;
  const fitCamera = () => {
    const w = surface.canvas.clientWidth || innerWidth;
    const h = surface.canvas.clientHeight || innerHeight;
    const aspect = w / Math.max(1, h);
    const v = camera.view;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let cx0 = -SIZE / 2;
    let cx1 = SIZE / 2;
    let cz0 = -SIZE / 2;
    let cz1 = SIZE / 2;
    let yTop = 1.4;
    let yBottom = SEA_Y;
    if (focus) {
      const [fx, fz] = centre(focus);
      const r = isBigKind(focus) ? 1.05 : 0.6;
      cx0 = fx - r;
      cx1 = fx + r;
      cz0 = fz - r;
      cz1 = fz + r;
      yTop = isBigKind(focus) ? 0.9 : 1.4;
      yBottom = -0.1;
    }
    for (const x of [cx0, cx1])
      for (const z of [cz0, cz1])
        for (const y of [yBottom, yTop]) {
          const vx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
          const vy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
          x0 = Math.min(x0, vx);
          x1 = Math.max(x1, vx);
          y0 = Math.min(y0, vy);
          y1 = Math.max(y1, vy);
        }
    // Leave the button bar its strip at the bottom.
    const bar = Math.min(0.4, BAR_PX / Math.max(1, h));
    const cx = (x0 + x1) / 2;
    let hw = ((x1 - x0) / 2) * (1 + MARGIN);
    let hh = ((y1 - y0) / 2) * (1 + MARGIN);
    const usable = 1 - bar;
    if (hw / (hh / usable) < aspect) hw = (hh / usable) * aspect;
    else hh = (hw / aspect) * usable;
    const full = hh / usable;
    const bottom = y0 - (y1 - y0) * (MARGIN / 2) - full * 2 * bar;
    mat4.ortho(proj, cx - hw, cx + hw, bottom, bottom + full * 2, 1, CAM_DIST * 2);
    camera.setProjection(proj);
  };
  const offResize = surface.onResize(() => fitCamera());

  // ── State and controls ─────────────────────────────────────────────────────────────────────
  let spin = q.get('spin') !== '0';
  let silhouette = q.get('sil') === '1';
  let yaw = Number(q.get('yaw') ?? facingOf('S'));
  let root: HTMLElement | null = null;
  let info: HTMLElement | null = null;
  let name: HTMLElement | null = null;
  const buttons = new Map<string, HTMLButtonElement>();
  let acc = 0;
  let frames = 0;

  const targets = (): readonly UnitKind[] => (focus ? [focus] : UNIT_KINDS);
  const doPose = (p: UnitPose) => {
    for (const k of targets()) units.pose(k, p);
    if (!focus || focus === 'singer') for (const [id] of CHOIR) units.pose(id, p);
  };
  const applyLook = () => {
    units.silhouette = silhouette;
    if (silhouette) {
      ctx.post.set({
        bloom: { enabled: false },
        ao: { enabled: false },
        vignette: { enabled: false },
      });
    } else {
      ctx.post.set({
        bloom: { enabled: true, intensity: 0.7, threshold: 1.0, knee: 0.35, scatter: 0.65 },
        ao: { enabled: true, radius: 0.5, intensity: 0.9, bias: 0.03, power: 1.3 },
        vignette: {
          enabled: true,
          intensity: 0.35,
          radius: 0.6,
          softness: 0.6,
          color: [0, 0.01, 0.012],
        },
        grade: { enabled: true, tonemap: 'aces', exposure: 1.15, saturation: 1.0, contrast: 1.05 },
      });
    }
    buttons.get('sil')?.setAttribute('aria-pressed', String(silhouette));
    buttons.get('spin')?.setAttribute('aria-pressed', String(spin));
    buttons.get('close')?.setAttribute('aria-pressed', String(focus !== null));
    if (name) name.textContent = focus ?? '';
    fitCamera();
  };

  const button = (id: string, label: string, on: () => void) => {
    const doc = ctx.ui.layers.panels.ownerDocument;
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.testid = `units-${id}`;
    b.addEventListener('click', on);
    buttons.set(id, b);
    return b;
  };

  return {
    name: 'dev:units',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      root = doc.createElement('section');
      root.className = 'sw-units';
      root.dataset.testid = 'units-gallery';
      const style = doc.createElement('style');
      style.textContent = CSS;
      info = doc.createElement('p');
      info.className = 'sw-units__info';
      name = doc.createElement('p');
      name.className = 'sw-units__name';
      const bar = doc.createElement('div');
      bar.className = 'sw-units__bar';
      bar.append(
        button('spin', 'Turn', () => {
          spin = !spin;
          applyLook();
        }),
        button('sil', 'Shape', () => {
          silhouette = !silhouette;
          applyLook();
        }),
        button('close', 'Close', () => {
          focus = focus ? null : 'wren';
          applyLook();
        }),
        button('next', 'Next', () => {
          const i = focus ? UNIT_KINDS.indexOf(focus) : -1;
          focus = UNIT_KINDS[(i + 1) % UNIT_KINDS.length]!;
          applyLook();
        }),
      );
      const gap = doc.createElement('span');
      gap.className = 'sw-units__gap';
      bar.append(gap);
      for (const p of UNIT_POSES) {
        bar.append(button(`pose-${p}`, p[0]!.toUpperCase() + p.slice(1), () => doPose(p)));
      }
      root.append(style, info, name, bar);
      ctx.ui.layers.panels.append(root);
      const close = q.get('close') as UnitKind | null;
      if (close && UNIT_KINDS.includes(close)) focus = close;
      const pose = q.get('pose') as UnitPose | null;
      if (pose && UNIT_POSES.includes(pose)) doPose(pose);
      applyLook();
      (window as unknown as { __swUnits: unknown }).__swUnits = probe;
    },
    exit() {
      root?.remove();
      root = null;
      offResize?.();
      ctx.post.set(neutralPostSettings());
      ctx.post.set({ grade: { tonemap: 'none' } });
      units.destroy();
    },
    update(dt) {
      if (spin) {
        yaw += dt * 0.6;
        for (let i = 0; i < UNIT_KINDS.length; i++) units.face(UNIT_KINDS[i]!, yaw, 0);
        for (let i = 0; i < CHOIR.length; i++) units.face(CHOIR[i]![0], yaw, 0);
      }
      units.update(dt);
      acc += dt;
      frames++;
      if (acc >= 0.5) {
        probe.frameMs = (acc / frames) * 1000;
        acc = 0;
        frames = 0;
        const s = renderer.stats;
        probe.drawCalls = s.drawCalls;
        probe.unitDraws = units.drawCalls;
        probe.triangles = units.triangles;
        if (info) {
          info.textContent = `draws ${s.drawCalls} (units ${units.drawCalls})  unit tris ${units.triangles}\n${probe.frameMs.toFixed(1)} ms`;
        }
        probe.ready = true;
      }
    },
    render(frame) {
      frame.clearColor.r = sea.r;
      frame.clearColor.g = sea.g;
      frame.clearColor.b = sea.b;
      // Silhouette: no light at all, so a black tint is black.
      if (silhouette) {
        lights.ambient.fill(0);
        lights.sun.color = BLACK;
      } else {
        lights.ambient.set(AMBIENT);
        lights.sun.color = SUN;
      }
      const kL = silhouette ? 0 : units.glowPoint('hesper', lantern.position);
      tintLight(lantern.color, RIME, 1.6 * kL);
      const kR = silhouette ? 0 : units.glowPoint('wren', rod.position);
      tintLight(rod.color, CHARGE, 0.9 * kR);
      const kF = silhouette ? 0 : units.glowPoint('siphon', fed.position);
      tintLight(fed.color, EYE, kF);
      frame.lights = lights;
      if (!silhouette) frame.list(tiles);
      units.render(frame);
    },
  };
}
