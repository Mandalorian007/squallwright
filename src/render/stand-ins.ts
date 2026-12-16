/**
 * Placeholder units: simple shapes that pass the silhouette test (wrights tall and vertical with
 * one glowing instrument, the Drowned low, wide and shelled with signal eyes) until the units
 * lane's models merge. Every unit is drawn through `drawUnit` alone, so swapping in the units
 * lane's API is a one-line change where index.ts imports it.
 */
import type { Material } from '@thunderclap-engine/engine/render';
import type { Assets } from './assets';
import { GLOW, HEX, lin, mixLin, WRIGHT_HEX } from './colors';
import type { Drawer, Rgba } from './draw';
import type { UnitView } from './model';

const C = {
  wren: lin(WRIGHT_HEX.wren, 1, 0.55),
  osric: lin(WRIGHT_HEX.osric, 1, 0.45),
  hesper: lin(HEX.slate, 1, 1.6),
  hesperHood: lin(WRIGHT_HEX.hesper, 1, 0.35),
  skin: lin(HEX.bone, 1, 0.55),
  hat: lin('#3a3022', 1, 1),
  copper: lin('#b0673a', 1, 0.8),
  brass: lin('#b48a3c', 1, 0.8),
  sail: lin(HEX.whitewash, 1, 0.6),
  charge: lin(HEX.charge),
  rime: lin(HEX.rime),
  shell: lin(HEX.bone, 1, 0.62),
  shellDark: mixLin(HEX.bone, HEX.drownedBody, 0.55, 0.7),
  body: lin(HEX.drownedBody, 1, 1.2),
  eye: lin(HEX.signal),
  sac: mixLin(HEX.tide, HEX.drownedBody, 0.3, 1.1),
  ice: lin(HEX.rime, 0.42),
  mire: lin(HEX.tide, 0.85, 0.7),
  pipOn: lin(HEX.whitewash, 1, 0.9),
  pipOff: lin(HEX.outline, 1),
  white: [1, 1, 1, 1],
};

/** Scratch colour for hit flashes (no allocation per draw). */
const flashC = new Float32Array(4);

interface Ctx {
  d: Drawer;
  a: Assets;
  mat: Material;
  alpha: number;
  hit: number;
  shadow: boolean;
  x: number;
  y: number;
  z: number;
  /** cos/sin of the facing. */
  fc: number;
  fs: number;
  rot: number;
  s: number;
}
const k: Ctx = {
  d: null as unknown as Drawer,
  a: null as unknown as Assets,
  mat: null as unknown as Material,
  alpha: 1,
  hit: 0,
  shadow: true,
  x: 0,
  y: 0,
  z: 0,
  fc: 1,
  fs: 0,
  rot: 0,
  s: 1,
};

function col(c: Rgba): Rgba {
  if (k.hit <= 0) return c;
  const t = k.hit * 0.7;
  flashC[0] = c[0]! + (1 - c[0]!) * t;
  flashC[1] = c[1]! + (1 - c[1]!) * t;
  flashC[2] = c[2]! + (1 - c[2]!) * t;
  flashC[3] = c[3] ?? 1;
  return flashC;
}

/** A part at local (fx forward, fy up, fz side) in the unit's frame. */
function part(
  mesh: keyof Pick<Assets, 'cube' | 'ball' | 'rod' | 'peak' | 'ring'>,
  fx: number,
  fy: number,
  fz: number,
  sx: number,
  sy: number,
  sz: number,
  c: Rgba,
  emissive = 0,
): void {
  const s = k.s;
  // Local +x is the facing; local +z is to its right.
  const wx = k.x + (fx * k.fc + fz * k.fs) * s;
  const wz = k.z + (-fx * k.fs + fz * k.fc) * s;
  k.d.mesh(
    k.a[mesh],
    emissive > 0 && k.alpha >= 1 ? k.a.solid : k.mat,
    wx,
    k.y + fy * s,
    wz,
    sx * s,
    sy * s,
    sz * s,
    k.rot,
    emissive > 0 ? c : col(c),
    k.alpha,
    emissive,
    k.shadow,
  );
}

function wright(u: UnitView, t: number): void {
  const bob = Math.sin(t * 2 + u.seed * 6) * 0.012;
  switch (u.def) {
    case 'osric': {
      // The widest: barrel chest, sailcloth fan in a brass ring held to one side.
      part('rod', 0, 0.3 + bob, 0, 0.46, 0.5, 0.46, C.osric);
      part('ball', 0, 0.62 + bob, 0, 0.3, 0.28, 0.3, C.skin);
      part('rod', 0, 0.77 + bob, 0, 0.3, 0.06, 0.3, C.hat);
      part('rod', 0.02, 0.45 + bob, 0.36, 0.42, 0.04, 0.42, C.brass);
      part('rod', 0.02, 0.45 + bob, 0.36, 0.36, 0.05, 0.36, C.sail, 0);
      part('ball', 0.02, 0.45 + bob, 0.36, 0.07, 0.07, 0.07, C.charge, GLOW.chargeSoft);
      break;
    }
    case 'hesper': {
      // The tallest: slate cloak, hood, crook with a fen lantern (rime light) held high.
      part('rod', 0, 0.36 + bob, 0, 0.3, 0.72, 0.3, C.hesper);
      part('ball', 0, 0.8 + bob, 0, 0.26, 0.28, 0.26, C.hesperHood);
      part('peak', 0, 0.88 + bob, 0, 0.2, 0.22, 0.2, C.hesperHood);
      part('rod', 0.05, 0.6 + bob, 0.22, 0.04, 1.1, 0.04, C.hat);
      part('ball', 0.05, 1.18 + bob, 0.22, 0.12, 0.14, 0.12, C.rime, GLOW.rime * 1.6);
      break;
    }
    default: {
      // Wren (and any other wright): mustard coat, sou'wester, copper rod with a charge tip.
      part('rod', 0, 0.3 + bob, 0, 0.32, 0.6, 0.32, C.wren);
      part('ball', 0, 0.7 + bob, 0, 0.24, 0.24, 0.24, C.skin);
      part('rod', 0, 0.82 + bob, 0, 0.36, 0.05, 0.36, C.hat);
      part('ball', 0, 0.86 + bob, 0, 0.18, 0.12, 0.18, C.hat);
      part('rod', 0.08, 0.55 + bob, 0.22, 0.035, 0.9, 0.035, C.copper);
      part('ball', 0.08, 1.02 + bob, 0.22, 0.09, 0.09, 0.09, C.charge, GLOW.charge);
      break;
    }
  }
}

function eyes(fx: number, fy: number, spread: number, size: number): void {
  part('cube', fx, fy, -spread, size, size, size, C.eye, GLOW.eye);
  part('cube', fx, fy, spread, size, size, size, C.eye, GLOW.eye);
}

function drowned(u: UnitView, t: number): void {
  const breathe = 1 + Math.sin(t * 1.6 + u.seed * 6) * 0.02;
  switch (u.def) {
    case 'spitter': {
      part('ball', 0, 0.16, 0, 0.66, 0.3 * breathe, 0.6, C.shell);
      part('ball', -0.12, 0.34, 0, 0.36, 0.3 * breathe, 0.36, C.sac);
      part('rod', 0.18, 0.36, 0, 0.08, 0.26, 0.08, C.shellDark);
      eyes(0.3, 0.2, 0.1, 0.06);
      break;
    }
    case 'shellback': {
      part('cube', 0, 0.1, 0, 0.78, 0.16, 0.7, C.body);
      part('ball', 0, 0.22, 0, 0.86, 0.36 * breathe, 0.78, C.shell);
      part('cube', 0, 0.38, 0, 0.18, 0.08, 0.66, C.shellDark);
      eyes(0.42, 0.16, 0.14, 0.06);
      break;
    }
    case 'siphon': {
      const f = 0.18 + Math.sin(t * 2 + u.seed * 6) * 0.04;
      part('ball', 0, 0.3 + f, 0, 0.46, 0.4, 0.46, C.shellDark);
      part(
        'ball',
        0,
        0.3 + f,
        0,
        0.2,
        0.2,
        0.2,
        C.charge,
        u.charge > 0 ? GLOW.charge * (0.5 + u.charge * 0.5) : 0.15,
      );
      eyes(0.2, 0.36 + f, 0.08, 0.05);
      break;
    }
    case 'tidecaller': {
      part('ring', 0, 0.0, 0, 1.4, 1, 1.4, C.mire);
      part('ball', 0, 0.18, 0, 0.5, 0.52 * breathe, 0.5, C.shell);
      part('ball', 0.05, 0.42, 0, 0.26, 0.24, 0.26, C.shellDark);
      eyes(0.18, 0.44, 0.07, 0.05);
      break;
    }
    case 'maelstrom':
    case 'engine': {
      const spin = t * 0.6;
      part('ring', 0, 0.02, 0, 2.2, 6, 2.2, C.shell);
      part('ball', 0, 0.12, 0, 1.2, 0.3, 1.2, C.body);
      for (let i = 0; i < 8; i++) {
        const a = spin + (i * Math.PI) / 4;
        part('peak', Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, 0.14, 0.32, 0.14, C.shell);
      }
      part('ball', 0, 0.26, 0, 0.32, 0.22, 0.32, C.eye, GLOW.eye);
      break;
    }
    default: {
      // Beetle: domed shell, pincers, eye stalks.
      part('cube', 0, 0.08, 0, 0.6, 0.12, 0.5, C.body);
      part('ball', 0, 0.18, 0, 0.7, 0.34 * breathe, 0.62, C.shell);
      part('cube', 0.38, 0.1, -0.14, 0.22, 0.06, 0.07, C.shellDark);
      part('cube', 0.38, 0.1, 0.14, 0.22, 0.06, 0.07, C.shellDark);
      part('rod', 0.24, 0.34, -0.1, 0.03, 0.16, 0.03, C.shellDark);
      part('rod', 0.24, 0.34, 0.1, 0.03, 0.16, 0.03, C.shellDark);
      eyes(0.24, 0.43, 0.1, 0.06);
      break;
    }
  }
}

/** The pips above a unit: remaining HP lit, lost HP dark. */
function pips(u: UnitView, top: number): void {
  const n = u.maxHp;
  if (n <= 0) return;
  const w = 0.1;
  const gap = 0.03;
  const span = n * w + (n - 1) * gap;
  for (let i = 0; i < n; i++) {
    // Along the screen's horizontal (world -x+z diagonal under this camera).
    const o = -span / 2 + i * (w + gap) + w / 2;
    const on = i < u.hp;
    k.d.mesh(
      k.a.cube,
      k.a.solid,
      k.x - o * Math.SQRT1_2,
      top,
      k.z + o * Math.SQRT1_2,
      w,
      0.05,
      w,
      Math.PI / 4,
      on ? C.pipOn : C.pipOff,
      1,
      on ? 0.25 : 0,
      false,
    );
  }
}

/**
 * Draw one unit with its feet at world (x, y, z). `ghost` 0..1 fades it for see-through. This
 * is the one function the units lane's API replaces.
 */
export function drawUnit(
  d: Drawer,
  a: Assets,
  u: UnitView,
  x: number,
  y: number,
  z: number,
  ghost: number,
  t: number,
): void {
  const alpha = u.alpha * (1 - 0.7 * ghost);
  if (alpha <= 0.01) return;
  k.d = d;
  k.a = a;
  k.alpha = alpha;
  k.mat = alpha < 0.999 ? a.ghost : a.solid;
  k.shadow = alpha >= 0.999;
  k.hit = u.hit;
  k.x = x;
  k.y = y;
  k.z = z;
  k.rot = u.facing;
  k.fc = Math.cos(u.facing);
  k.fs = Math.sin(u.facing);
  k.s = u.scale * (u.size === 2 ? 1.6 : 1);
  if (u.mired) part('ring', 0, 0.01, 0, 1.6, 1, 1.6, C.mire);
  if (u.side === 'wright') wright(u, t);
  else drowned(u, t);
  if (u.frozen) {
    // A rime shell: a pale block around the unit.
    const h = u.side === 'wright' ? 1.05 : 0.55;
    d.mesh(
      a.cube,
      a.ghost,
      x,
      y + h / 2,
      z,
      0.74 * k.s,
      h * k.s,
      0.74 * k.s,
      0,
      C.ice,
      alpha,
      GLOW.rime * 0.35,
      false,
    );
  }
  if (ghost < 0.5 && u.alpha > 0.5) {
    const top =
      u.side === 'wright' ? (u.def === 'hesper' ? 1.38 : 1.18) : u.size === 2 ? 0.9 : 0.66;
    pips(u, y + top * k.s);
  }
}
