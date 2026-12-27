/**
 * The six Drowned (docs/design.md, model-sheet reads). Low, wide and shelled: wreck-plate and
 * barnacle over a dark body. Their eyes are the only light they carry, and it counts as Signal
 * (D-010).
 *
 * - Beetle: pincers and eye stalks.
 * - Spitter: bile sac and nozzle.
 * - Shellback: a hull with legs.
 * - Siphon: floats; glows when fed.
 * - Tidecaller: rises from its puddle.
 * - Harpooner: a whaler with a raised harpoon.
 * - Raker: a broad shell carrying a wide bone rake crosswise.
 * - Maelstrom (2×2): a toothed eye that fills its ring.
 */
import { type ModelBuilder as B, ModelBuilder, type ModelDef } from './build';
import { UNIT_HEX as C } from './colors';
import { type AnimIn, type AnimOut, jolt, nudge, release, resetPose, squash, windup } from './pose';

const TAU = Math.PI * 2;
const EYE = 1.7;

/** A scatter of barnacles (bone cones and nubs) on a curved shell, deterministic. */
export function barnacles(
  b: B,
  j: number,
  n: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  scale = 1,
): void {
  for (let i = 0; i < n; i++) {
    const u = ((i * 0.618 + seed * 0.31) % 1) * TAU;
    const v = 0.25 + 0.6 * (((i * 0.382 + seed * 0.17) % 1) * 0.9);
    const x = cx + Math.sin(u) * Math.sin(v * 1.4) * rx;
    const z = cz + Math.cos(u) * Math.sin(v * 1.4) * rz;
    const y = cy + Math.cos(v * 1.4) * ry;
    const s = (0.03 + 0.02 * ((i * 5 + seed) % 3)) * scale;
    b.cyl(j, i % 3 ? C.bone : C.whitewash, { at: [x, y, z], size: [s, s * 0.8, s] }, 0.25, 0.5, 5);
  }
}

// ── Brine beetle ─────────────────────────────────────────────────────────────────────────────

const BT = { root: 0, body: 1, clawL: 2, clawR: 3, stalks: 4, legs: 5 } as const;

export function buildBeetle(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.14, 0);
  const clawL = b.joint('clawL', body, -0.15, 0.13, 0.2);
  const clawR = b.joint('clawR', body, 0.15, 0.13, 0.2);
  const stalks = b.joint('stalks', body, 0, 0.2, 0.17);
  const legs = b.joint('legs', root, 0, 0.1, 0);

  b.ball(body, C.foeBody, { at: [0, 0.13, 0], size: [0.5, 0.2, 0.6] });
  // Wreck-plate: two overlapping plates with an iron seam and rivets. The body stays dark
  // (docs/design.md: Drowned body #22302f; critic3 found the old bone shell read as a white,
  // lit body). Bone shows only in a thin rim, the barnacles and the pincers; the eyes glow.
  b.ball(body, C.foeBody, { at: [0, 0.2, -0.05], size: [0.56, 0.2, 0.5] });
  b.ring(body, C.bone, { at: [0, 0.17, -0.05], size: [1, 0.6, 0.9] }, 0.27, 0.014, 14);
  b.ball(body, C.silt, { at: [0, 0.18, 0.13], size: [0.46, 0.16, 0.28], rot: [0.25, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.27, -0.02], size: [0.04, 0.05, 0.46] });
  b.box(body, C.rust, { at: [0, 0.235, 0.1], size: [0.4, 0.03, 0.04], rot: [0.25, 0, 0] });
  barnacles(b, body, 5, 0, 0.18, -0.08, 0.24, 0.1, 0.22, 1);
  // Head and eye stalks.
  b.ball(body, C.foeBody, { at: [0, 0.15, 0.25], size: [0.22, 0.12, 0.14] });
  for (const x of [-0.06, 0.06]) {
    b.cyl(
      stalks,
      C.foeBody,
      { at: [x, 0.27, 0.21], size: [0.025, 0.15, 0.025], rot: [0.3, 0, x * 3] },
      0.5,
      0.5,
      4,
    );
    b.ball(
      stalks,
      C.drownedEye,
      { at: [x * 1.5, 0.35, 0.235], size: 0.07, glow: 'eye', power: EYE },
      0,
    );
  }
  // Pincers: an arm and two jaws each.
  for (const [j, sx] of [
    [clawL, -1],
    [clawR, 1],
  ] as const) {
    b.cyl(
      j,
      C.foeBody,
      { at: [sx * 0.2, 0.12, 0.28], size: [0.05, 0.18, 0.05], rot: [1.25, 0, -sx * 0.4] },
      0.5,
      0.5,
      5,
    );
    b.ball(j, C.bone, { at: [sx * 0.24, 0.12, 0.35], size: [0.1, 0.07, 0.13] });
    b.box(j, C.bone, {
      at: [sx * 0.21, 0.13, 0.42],
      size: [0.03, 0.04, 0.12],
      rot: [0, sx * 0.35, 0],
    });
    b.box(j, C.bone, {
      at: [sx * 0.28, 0.12, 0.42],
      size: [0.03, 0.04, 0.12],
      rot: [0, -sx * 0.25, 0],
    });
  }
  // Legs: three a side, splayed.
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -0.12 + i * 0.12;
      b.cyl(
        legs,
        C.foeBody,
        { at: [sx * 0.27, 0.06, z], size: [0.03, 0.2, 0.03], rot: [0, 0, sx * 1.0] },
        0.5,
        0.5,
        4,
      );
    }
  }
  return b.build();
}

export function animateBeetle(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  nudge(p, BT.body, 0, 0.006 * Math.sin(t * 2.1), 0, 0, 0, 0.02 * Math.sin(t * 1.3));
  nudge(p, BT.stalks, 0, 0, 0, 0.15 * Math.sin(t * 1.7), 0.2 * Math.sin(t * 0.9), 0);
  nudge(p, BT.clawL, 0, 0, 0, 0, 0.08 * Math.sin(t * 1.1), 0);
  nudge(p, BT.clawR, 0, 0, 0, 0, -0.08 * Math.sin(t * 1.1 + 1), 0);
  // Scuttle.
  const sc = Math.sin(a.stride * 2);
  nudge(p, BT.legs, 0, 0.015 * Math.abs(sc) * g, 0, 0, 0.25 * sc * g, 0);
  nudge(p, BT.body, 0, 0.012 * Math.abs(Math.cos(a.stride * 2)) * g, 0, 0, 0.06 * sc * g, 0);
  // Snap: rear back, then lunge and close both pincers.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, BT.body, 0, 0.03 * w, -0.06 * w + 0.12 * r, -0.3 * w + 0.15 * r, 0, 0);
  nudge(p, BT.clawL, 0, 0, 0, -0.4 * w, -0.5 * w + 0.35 * r, 0);
  nudge(p, BT.clawR, 0, 0, 0, -0.4 * w, 0.5 * w - 0.35 * r, 0);
  const h = jolt(a.hit);
  nudge(p, BT.body, 0, 0, 0, -0.25 * h, 0, 0.15 * h);
  nudge(p, BT.stalks, 0, 0, 0, -0.6 * h, 0, 0);
  out.glow[2] = 1 + 0.3 * w + 0.5 * r;
}

// ── Spitter ──────────────────────────────────────────────────────────────────────────────────

const SP = { root: 0, body: 1, sac: 2, nozzle: 3, legs: 4 } as const;

export function buildSpitter(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.12, 0);
  const sac = b.joint('sac', body, 0, 0.2, -0.08);
  const nozzle = b.joint('nozzle', body, 0, 0.25, 0.14);
  const legs = b.joint('legs', root, 0, 0.08, 0);

  b.ball(body, C.foeBody, { at: [0, 0.14, 0.04], size: [0.46, 0.22, 0.46] });
  b.ball(body, C.bone, { at: [0, 0.17, 0.17], size: [0.38, 0.16, 0.22], rot: [0.4, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.2, 0.25], size: [0.3, 0.025, 0.04], rot: [0.4, 0, 0] });
  for (const x of [-0.08, 0.08]) {
    b.ball(body, C.drownedEye, { at: [x, 0.16, 0.27], size: 0.065, glow: 'eye', power: EYE }, 0);
  }
  // The bile sac: bulging, banded, wider than it is tall.
  b.ball(sac, C.bile, { at: [0, 0.32, -0.08], size: [0.48, 0.34, 0.44] });
  b.ring(sac, C.foeBody, { at: [0, 0.3, -0.08], size: [1, 1, 0.92] }, 0.235, 0.015, 14);
  b.ring(sac, C.foeBody, { at: [0, 0.39, -0.08], size: [1, 1, 0.92] }, 0.185, 0.013, 14);
  barnacles(b, sac, 3, 0, 0.34, -0.12, 0.2, 0.14, 0.18, 4);
  // The nozzle: an iron-ringed bone spout aimed up and forward.
  b.cyl(
    nozzle,
    C.bone,
    { at: [0, 0.31, 0.2], size: [0.08, 0.2, 0.08], rot: [0.75, 0, 0] },
    0.38,
    0.5,
    6,
  );
  b.ring(nozzle, C.iron, { at: [0, 0.36, 0.26], rot: [0.75, 0, 0] }, 0.035, 0.012, 8);
  for (const sx of [-1, 1]) {
    for (const z of [-0.08, 0.12]) {
      b.cyl(
        legs,
        C.foeBody,
        { at: [sx * 0.22, 0.05, z], size: [0.045, 0.16, 0.045], rot: [0, 0, sx * 0.9] },
        0.5,
        0.5,
        4,
      );
    }
  }
  return b.build();
}

export function animateSpitter(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const pulse = Math.sin(t * 2.2);
  squash(p, SP.sac, 1 + 0.03 * pulse, 1 - 0.02 * pulse, 1 + 0.03 * pulse);
  nudge(p, SP.nozzle, 0, 0, 0, 0.06 * Math.sin(t * 0.8), 0.1 * Math.sin(t * 0.5), 0);
  const sc = Math.sin(a.stride * 2);
  nudge(p, SP.legs, 0, 0.012 * Math.abs(sc) * g, 0, 0, 0.2 * sc * g, 0);
  nudge(p, SP.body, 0, 0.015 * Math.abs(Math.cos(a.stride * 2)) * g, 0, 0, 0, 0.06 * sc * g);
  // Lob: the sac swells, then squeezes as the nozzle kicks.
  const w = windup(a.act);
  const r = release(a.act);
  squash(p, SP.sac, 1 + 0.18 * w - 0.15 * r, 1 + 0.2 * w - 0.2 * r, 1 + 0.18 * w - 0.12 * r);
  nudge(p, SP.nozzle, 0, 0, 0, -0.25 * w + 0.35 * r, 0, 0);
  nudge(p, SP.body, 0, 0, -0.04 * r, -0.12 * w + 0.1 * r, 0, 0);
  const h = jolt(a.hit);
  nudge(p, SP.body, 0, 0, 0, -0.2 * h, 0, 0.12 * h);
  squash(p, SP.sac, 1 + 0.15 * h, 1 - 0.15 * h, 1 + 0.15 * h);
  out.glow[2] = 1 + 0.4 * w + 0.4 * r;
}

// ── Shellback ────────────────────────────────────────────────────────────────────────────────

const SB = { root: 0, hull: 1, head: 2, legs: 3 } as const;

export function buildShellback(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const hull = b.joint('hull', root, 0, 0.12, 0);
  const head = b.joint('head', hull, 0, 0.12, 0.3);
  const legs = b.joint('legs', root, 0, 0.1, 0);

  b.ball(hull, C.foeBody, { at: [0, 0.12, 0], size: [0.72, 0.16, 0.8] });
  // The hull: keel up, strakes along its sides, crusted with barnacles.
  b.ball(hull, C.bone, { at: [0, 0.24, 0], size: [0.84, 0.46, 0.88] }, 1);
  for (const [y, w] of [
    [0.17, 0.85],
    [0.29, 0.72],
  ] as const) {
    b.ring(hull, C.rust, { at: [0, y, 0], size: [1, 1, 1.05] }, w / 2, 0.018, 16);
  }
  b.box(hull, C.wood, { at: [0, 0.465, 0], size: [0.06, 0.05, 0.66] });
  b.box(hull, C.iron, { at: [0, 0.47, 0.32], size: [0.05, 0.08, 0.06], rot: [0.5, 0, 0] });
  barnacles(b, hull, 9, 0, 0.22, -0.02, 0.36, 0.22, 0.4, 2);
  // A low head under the bow rim.
  b.ball(head, C.foeBody, { at: [0, 0.12, 0.37], size: [0.3, 0.14, 0.16] });
  for (const x of [-0.08, 0.08]) {
    b.ball(head, C.drownedEye, { at: [x, 0.14, 0.44], size: 0.068, glow: 'eye', power: EYE }, 0);
  }
  // Four thick legs, braced like an anchor.
  for (const sx of [-1, 1]) {
    for (const z of [-0.22, 0.2]) {
      b.cyl(
        legs,
        C.foeBody,
        { at: [sx * 0.36, 0.085, z], size: [0.1, 0.16, 0.1], rot: [0, 0, sx * 0.6] },
        0.45,
        0.6,
        5,
      );
      b.ball(legs, C.iron, { at: [sx * 0.41, 0.03, z], size: [0.11, 0.05, 0.12] }, 0);
    }
  }
  return b.build();
}

export function animateShellback(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const breathe = Math.sin(t * 0.9);
  nudge(p, SB.hull, 0, 0.008 * breathe, 0, 0, 0, 0);
  nudge(p, SB.head, 0, 0, 0.01 * Math.sin(t * 0.6), 0, 0.15 * Math.sin(t * 0.43), 0);
  const sc = Math.sin(a.stride);
  nudge(p, SB.hull, 0, 0.015 * Math.abs(sc) * g, 0, 0, 0, 0.06 * sc * g);
  nudge(p, SB.legs, 0, 0, 0, 0, 0.12 * sc * g, 0);
  // Slam: rear the bow up, then bring it down.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, SB.hull, 0, 0.05 * w, 0.05 * r, -0.35 * w + 0.12 * r, 0, 0);
  nudge(p, SB.head, 0, 0, 0.05 * r, 0.2 * w, 0, 0);
  const h = jolt(a.hit);
  nudge(p, SB.hull, 0, -0.02 * h, 0, 0, 0, 0.1 * h);
  nudge(p, SB.head, 0, 0, -0.05 * h, 0, 0, 0);
  out.glow[2] = 1 + 0.3 * w + 0.4 * r;
}

// ── Siphon ───────────────────────────────────────────────────────────────────────────────────

const SI = { root: 0, bell: 1, core: 2, tendrils: 3 } as const;

export function buildSiphon(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const bell = b.joint('bell', root, 0, 0.35, 0);
  const core = b.joint('core', bell, 0, 0.4, 0.17);
  const tendrils = b.joint('tendrils', bell, 0, 0.3, 0);

  // The bell: a dark dome under bone plates, a skirt of plates round the rim.
  b.lathe(
    bell,
    C.foeBody,
    [0.31, 0.28, 0.3, 0.36, 0.25, 0.46, 0.15, 0.54, 0.0, 0.57],
    { at: [0, 0, 0] },
    10,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.box(bell, i % 2 ? C.bone : C.iron, {
      at: [Math.sin(a) * 0.27, 0.42, Math.cos(a) * 0.27],
      size: [0.14, 0.11, 0.025],
      rot: [-0.5, a, 0],
    });
  }
  b.ball(bell, C.bone, { at: [0, 0.54, 0], size: [0.18, 0.08, 0.18] });
  barnacles(b, bell, 4, 0, 0.47, 0, 0.2, 0.08, 0.2, 3);
  // The core: the eye it feeds through, and three vents that glow with it.
  b.ball(core, C.drownedEye, {
    at: [0, 0.4, 0.27],
    size: [0.1, 0.1, 0.06],
    glow: 'eye',
    power: 1.1,
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    b.ball(
      core,
      C.drownedEye,
      {
        at: [Math.sin(a) * 0.12, 0.53, Math.cos(a) * 0.12],
        size: [0.05, 0.03, 0.05],
        glow: 'eye',
        power: 1.1,
      },
      0,
    );
  }
  // Tendrils hang toward the ground.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const x = Math.sin(a) * 0.2;
    const z = Math.cos(a) * 0.2;
    b.tube(
      tendrils,
      C.foeBody,
      [x, 0.3, z, x * 1.1, 0.2, z * 1.1, x * 0.9, 0.11, z * 0.9],
      0.022,
      { at: [0, 0, 0] },
      5,
    );
  }
  return b.build();
}

export function animateSiphon(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  // It floats: a slow bob and drift, lower when mired.
  const bob = 0.04 * Math.sin(t * 1.6) * (1 - a.mired);
  nudge(p, SI.root, 0, bob, 0, 0, t * 0.15, 0);
  nudge(p, SI.tendrils, 0, 0, 0, 0.12 * Math.sin(t * 2.1), 0, 0.1 * Math.sin(t * 1.7));
  squash(
    p,
    SI.bell,
    1 + 0.03 * Math.sin(t * 1.6 + 1),
    1 - 0.03 * Math.sin(t * 1.6 + 1),
    1 + 0.03 * Math.sin(t * 1.6 + 1),
  );
  nudge(p, SI.root, 0, 0, 0, 0.15 * a.gait, 0, 0);
  // Fed: the core swells and burns brighter with each stored charge.
  const fed = a.charge;
  const cs = 1 + 0.35 * fed + 0.06 * fed * Math.sin(t * 9);
  squash(p, SI.core, cs, cs, cs);
  const w = windup(a.act);
  const r = release(a.act);
  squash(p, SI.bell, 1 + 0.15 * w - 0.1 * r, 1 - 0.12 * w + 0.15 * r, 1 + 0.15 * w - 0.1 * r);
  nudge(p, SI.root, 0, 0.06 * r, 0.05 * r, 0, 0, 0);
  const h = jolt(a.hit);
  nudge(p, SI.root, 0, -0.04 * h, 0, -0.3 * h, 0, 0.2 * h);
  out.glow[2] = 0.9 + 0.85 * fed + 0.15 * fed * Math.sin(t * 9) + 0.3 * r;
}

// ── Tidecaller ───────────────────────────────────────────────────────────────────────────────

const TC = { root: 0, puddle: 1, body: 2, head: 3, armL: 4, armR: 5 } as const;

export function buildTidecaller(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const puddle = b.joint('puddle', root, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.02, 0);
  const head = b.joint('head', body, 0, 0.42, 0.04);
  const armL = b.joint('armL', body, -0.13, 0.36, 0.02);
  const armR = b.joint('armR', body, 0.13, 0.36, 0.02);

  // Its puddle, with a ripple ring.
  b.cyl(puddle, C.tide, { at: [0, 0.012, 0], size: [0.82, 0.02, 0.76] }, 0.5, 0.5, 14);
  b.ring(puddle, C.gale, { at: [0, 0.025, 0], size: [1, 0.4, 0.92] }, 0.3, 0.008, 16);
  // A body that rises out of the water: no legs, a hunched carapace, a conch hood.
  b.lathe(
    body,
    C.foeBody,
    [0.22, 0.0, 0.2, 0.12, 0.15, 0.28, 0.13, 0.38, 0.08, 0.44],
    { at: [0, 0, 0] },
    10,
  );
  b.ball(body, C.bone, { at: [0, 0.27, -0.07], size: [0.34, 0.3, 0.24], rot: [-0.3, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.3, -0.18], size: [0.03, 0.2, 0.04], rot: [-0.3, 0, 0] });
  barnacles(b, body, 4, 0, 0.27, -0.08, 0.16, 0.13, 0.12, 6);
  b.lathe(
    head,
    C.bone,
    [0.1, 0.4, 0.11, 0.46, 0.08, 0.53, 0.04, 0.59, 0.0, 0.62],
    {
      at: [0, 0, -0.03],
      rot: [-0.35, 0, 0],
    },
    8,
  );
  b.ball(head, C.foeBody, { at: [0, 0.46, 0.1], size: [0.13, 0.1, 0.08] });
  for (const x of [-0.045, 0.045]) {
    b.ball(head, C.drownedEye, { at: [x, 0.47, 0.135], size: 0.05, glow: 'eye', power: EYE }, 0);
  }
  // Long arms, raised to sing the water up.
  for (const [j, sx] of [
    [armL, -1],
    [armR, 1],
  ] as const) {
    b.tube(
      j,
      C.foeBody,
      [sx * 0.13, 0.36, 0.02, sx * 0.22, 0.4, 0.06, sx * 0.27, 0.5, 0.08],
      0.026,
      { at: [0, 0, 0] },
      5,
    );
    b.cyl(
      j,
      C.bone,
      { at: [sx * 0.28, 0.55, 0.08], size: [0.04, 0.09, 0.04], rot: [0, 0, sx * -0.2] },
      0,
      0.5,
      4,
    );
  }
  return b.build();
}

export function animateTidecaller(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const sway = Math.sin(t * 1.3);
  nudge(p, TC.body, 0, 0.015 * Math.sin(t * 1.9), 0, 0.03 * sway, 0, 0.05 * sway);
  nudge(p, TC.armL, 0, 0, 0, 0, 0, -0.15 * Math.sin(t * 1.9));
  nudge(p, TC.armR, 0, 0, 0, 0, 0, 0.15 * Math.sin(t * 1.9 + 0.6));
  squash(p, TC.puddle, 1 + 0.03 * Math.sin(t * 2.4), 1, 1 + 0.03 * Math.sin(t * 2.4));
  // Moving: it sinks into its puddle and slides.
  nudge(p, TC.body, 0, -0.12 * a.gait, 0, 0.15 * a.gait, 0, 0);
  // Flood: arms high, the body rises and the puddle spreads.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, TC.body, 0, 0.05 * w + 0.03 * r, 0, -0.2 * w, 0, 0);
  nudge(p, TC.armL, 0, 0.04 * w, 0, -0.3 * w, 0, -0.6 * w - 0.3 * r);
  nudge(p, TC.armR, 0, 0.04 * w, 0, -0.3 * w, 0, 0.6 * w + 0.3 * r);
  squash(p, TC.puddle, 1 + 0.35 * r, 1, 1 + 0.35 * r);
  const h = jolt(a.hit);
  nudge(p, TC.body, 0, -0.03 * h, 0, -0.3 * h, 0, 0.15 * h);
  out.glow[2] = 1 + 0.5 * w + 0.3 * r;
}

// ── Harpooner ────────────────────────────────────────────────────────────────────────────────

const HP = { root: 0, body: 1, head: 2, arm: 3, coil: 4 } as const;

/**
 * A drowned whaler (enemies21): the Tidecaller's hunched carapace on two stubby legs, a rust
 * collar, a coil of rope at its hip and a long iron harpoon levelled forward with a bone barb.
 * The pole is its silhouette: no other Drowned carries a weapon.
 */
export function buildHarpooner(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.04, 0);
  const head = b.joint('head', body, 0, 0.3, 0.06);
  const arm = b.joint('arm', body, 0.16, 0.28, 0.02);
  const coil = b.joint('coil', body, -0.2, 0.14, 0);

  // A squat, hunched carapace on two stubby legs (low and wide, like every Drowned).
  b.lathe(
    body,
    C.foeBody,
    [0.24, 0.0, 0.24, 0.08, 0.2, 0.2, 0.14, 0.28, 0.06, 0.32],
    { at: [0, 0, 0] },
    10,
  );
  b.ring(body, C.rust, { at: [0, 0.25, 0] }, 0.16, 0.025, 12);
  b.ball(body, C.foeBody, { at: [0, 0.2, -0.1], size: [0.4, 0.22, 0.26], rot: [-0.3, 0, 0] });
  barnacles(b, body, 4, 0, 0.2, -0.1, 0.18, 0.1, 0.12, 9);
  for (const x of [-0.1, 0.1]) {
    b.cyl(body, C.foeBody, { at: [x, 0.0, 0.02], size: [0.07, 0.06, 0.07] }, 0.5, 0.5, 5);
  }
  // Head: a low bone skull-cap with two eyes.
  b.ball(head, C.bone, { at: [0, 0.33, 0.04], size: [0.18, 0.12, 0.18] });
  b.ball(head, C.foeBody, { at: [0, 0.31, 0.11], size: [0.13, 0.08, 0.07] });
  for (const x of [-0.045, 0.045]) {
    b.ball(head, C.drownedEye, { at: [x, 0.32, 0.145], size: 0.045, glow: 'eye', power: EYE }, 0);
  }
  // Coiled line at the hip.
  b.ring(coil, C.rope, { at: [-0.2, 0.14, 0], rot: [0, 0, 1.4] }, 0.08, 0.022, 12);
  b.ring(coil, C.rope, { at: [-0.21, 0.14, 0], rot: [0, 0, 1.4] }, 0.055, 0.018, 10);
  // The harpoon, levelled forward at shoulder height: an iron shaft with a bone barb.
  b.tube(
    arm,
    C.foeBody,
    [0.16, 0.28, 0.02, 0.2, 0.33, 0.05, 0.2, 0.37, 0.08],
    0.028,
    { at: [0, 0, 0] },
    5,
  );
  b.cyl(
    arm,
    C.iron,
    { at: [0.2, 0.38, 0.1], size: [0.028, 0.56, 0.028], rot: [1.45, 0, 0] },
    0.5,
    0.5,
    5,
  );
  b.cyl(
    arm,
    C.bone,
    { at: [0.2, 0.395, 0.4], size: [0.08, 0.1, 0.08], rot: [1.45, 0, 0] },
    0,
    0.5,
    5,
  );
  return b.build();
}

export function animateHarpooner(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const sway = Math.sin(t * 1.4);
  nudge(p, HP.body, 0, 0.01 * Math.sin(t * 2), 0, 0.03 * sway, 0.05 * sway, 0);
  nudge(p, HP.arm, 0, 0, 0, 0.06 * Math.sin(t * 1.7), 0, 0);
  // Waddle.
  const sc = Math.sin(a.stride * 2);
  nudge(p, HP.body, 0, 0.02 * Math.abs(sc) * a.gait, 0, 0, 0, 0.08 * sc * a.gait);
  // Throw: the harpoon draws back, then lunges forward and down.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, HP.body, 0, 0, -0.04 * w + 0.08 * r, -0.25 * w + 0.2 * r, 0, 0);
  nudge(p, HP.arm, 0, 0.04 * w, -0.08 * w + 0.14 * r, -0.5 * w + 0.6 * r, 0, 0);
  nudge(p, HP.coil, 0, 0, 0, 0, 0.6 * r, 0);
  const h = jolt(a.hit);
  nudge(p, HP.body, 0, -0.02 * h, 0, -0.3 * h, 0, 0.15 * h);
  out.glow[2] = 1 + 0.4 * w + 0.4 * r;
}

// ── Raker ────────────────────────────────────────────────────────────────────────────────────

const RK = { root: 0, body: 1, head: 2, rake: 3 } as const;

/**
 * A drowned reaper (enemies21): a low, broad silt-crusted shell on four stubby legs, carrying a
 * wide bone rake crosswise in front of it, five rust tines pointing forward. The rake is as wide
 * as the swing is: three tiles across one face, so its silhouette is a bar, not a point.
 */
export function buildRaker(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.04, 0);
  const head = b.joint('head', body, 0, 0.22, 0.1);
  const rake = b.joint('rake', body, 0, 0.16, 0.2);

  // A broad, flat shell: wider than it is tall, crusted with silt.
  b.ball(body, C.foeBody, { at: [0, 0.12, -0.04], size: [0.5, 0.2, 0.42] });
  b.ball(body, C.silt, { at: [0, 0.2, -0.08], size: [0.34, 0.1, 0.28] });
  barnacles(b, body, 5, 0, 0.17, -0.06, 0.2, 0.06, 0.16, 13);
  for (const x of [-0.17, 0.17])
    for (const z of [-0.14, 0.06])
      b.cyl(body, C.foeBody, { at: [x, 0.0, z], size: [0.06, 0.06, 0.06] }, 0.5, 0.5, 5);
  // Head: a low bone brow with two eyes, set forward under the shell.
  b.ball(head, C.bone, { at: [0, 0.22, 0.12], size: [0.16, 0.09, 0.12] });
  for (const x of [-0.04, 0.04]) {
    b.ball(head, C.drownedEye, { at: [x, 0.23, 0.175], size: 0.04, glow: 'eye', power: EYE }, 0);
  }
  // Two short arms out to the rake's bar.
  for (const x of [-0.12, 0.12]) {
    b.tube(rake, C.foeBody, [x, 0.12, 0.08, x * 1.3, 0.16, 0.2], 0.026, { at: [0, 0, 0] }, 5);
  }
  // The rake: a bone bar laid crosswise, tines pointing forward and down.
  b.cyl(
    rake,
    C.bone,
    { at: [0, 0.16, 0.22], size: [0.032, 0.66, 0.032], rot: [0, 0, Math.PI / 2] },
    0.5,
    0.5,
    6,
  );
  for (let i = 0; i < 5; i++) {
    const x = -0.28 + i * 0.14;
    b.cyl(
      rake,
      C.rust,
      { at: [x, 0.13, 0.3], size: [0.035, 0.16, 0.035], rot: [1.9, 0, 0] },
      0,
      0.5,
      5,
    );
  }
  return b.build();
}

export function animateRaker(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const sway = Math.sin(t * 1.2);
  nudge(p, RK.body, 0, 0.01 * Math.sin(t * 1.8), 0, 0, 0.04 * sway, 0);
  nudge(p, RK.rake, 0, 0.01 * Math.sin(t * 1.6), 0, 0.04 * Math.sin(t * 1.6), 0, 0);
  // Scuttle.
  const sc = Math.sin(a.stride * 2);
  nudge(p, RK.body, 0, 0.015 * Math.abs(sc) * a.gait, 0, 0, 0, 0.06 * sc * a.gait);
  // Swing: the rake lifts and winds to one side, then sweeps flat across the front.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, RK.body, 0, 0, -0.03 * w + 0.06 * r, -0.15 * w + 0.12 * r, 0.25 * w - 0.35 * r, 0);
  nudge(p, RK.rake, 0, 0.06 * w - 0.04 * r, 0.06 * r, -0.4 * w + 0.35 * r, 0.5 * w - 0.7 * r, 0);
  const h = jolt(a.hit);
  nudge(p, RK.body, 0, -0.02 * h, 0, -0.25 * h, 0, 0.12 * h);
  out.glow[2] = 1 + 0.4 * w + 0.4 * r;
}

// ── The Maelstrom (2×2) ──────────────────────────────────────────────────────────────────────

const MS = { root: 0, ring: 1, teeth: 2, eye: 3, iris: 4, whirl: 5, ribs: 6 } as const;

/**
 * A boss reads at phone scale by its crown: six wreck ribs curl up out of the collar round the
 * eye, and a foam-streaked whirl fills the rest of the 2 × 2 footprint, so the mouth's ring is
 * visibly the size of the tiles it holds.
 */
export function buildMaelstrom(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const ring = b.joint('ring', root, 0, 0.1, 0);
  const teeth = b.joint('teeth', ring, 0, 0.15, 0);
  const eye = b.joint('eye', root, 0, 0.3, 0);
  const iris = b.joint('iris', eye, 0, 0.3, 0);
  const whirl = b.joint('whirl', root, 0, 0, 0);
  const ribs = b.joint('ribs', ring, 0, 0.2, 0);

  // The whirl: a low dark-water skirt out to the footprint, streaked with foam arcs.
  b.lathe(whirl, C.tide, [0.94, 0.0, 0.9, 0.04, 0.78, 0.07, 0.7, 0.05], { at: [0, 0, 0] }, 24);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const r = 0.76 + 0.05 * (i % 3);
    b.box(whirl, i % 2 ? C.gale : C.bone, {
      at: [Math.sin(a) * r, 0.06 + 0.01 * (i % 2), Math.cos(a) * r],
      size: [0.24 - 0.04 * (i % 3), 0.02, 0.035],
      rot: [0, a + 1.15, 0],
    });
  }
  // The ring: a wreck-plate collar round the mouth.
  b.ring(ring, C.foeBody, { at: [0, 0.12, 0] }, 0.74, 0.16, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.box(ring, i % 3 === 0 ? C.rust : C.iron, {
      at: [Math.sin(a) * 0.8, 0.2, Math.cos(a) * 0.8],
      size: [0.34, 0.16, 0.06],
      rot: [-0.55, a, 0.08 * ((i % 3) - 1)],
    });
  }
  barnacles(b, ring, 10, 0, 0.12, 0, 0.82, 0.12, 0.82, 5);
  // The crown: six wreck ribs, bone over iron, curling up and in over the eye.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const tall = i % 2 ? 0.66 : 0.78;
    const path: number[] = [];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const r = 0.84 - 0.06 * t - 0.2 * t * t * t;
      path.push(sa * r, tall * Math.sin(t * 1.35) * 1.03, ca * r);
    }
    b.tube(ribs, i % 3 === 0 ? C.whitewash : C.bone, path, 0.045, { at: [0, 0, 0] }, 5);
    // A band of iron where each rib leaves the collar.
    b.box(ribs, C.iron, {
      at: [sa * 0.84, 0.05, ca * 0.84],
      size: [0.14, 0.07, 0.12],
      rot: [0, a, 0],
    });
  }
  // Teeth: two rows of bone, angled in and up.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + (i % 2) * 0.1;
    const r = i % 2 ? 0.6 : 0.68;
    const len = i % 2 ? 0.22 : 0.3;
    b.cyl(
      teeth,
      C.bone,
      {
        at: [Math.sin(a) * r, 0.24, Math.cos(a) * r],
        size: [0.09, len, 0.09],
        rot: [-0.75, a, 0],
      },
      0,
      0.5,
      4,
    );
  }
  // The eye fills the ring: a dark globe, a glowing iris, a black slit.
  b.ball(eye, C.foeBody, { at: [0, 0.3, 0], size: [1.02, 0.6, 1.02] }, 2);
  b.ring(iris, C.drownedEye, { at: [0, 0.6, 0.02], size: [1, 1, 1] }, 0.2, 0.05, 18);
  b.cyl(
    iris,
    C.drownedEye,
    { at: [0, 0.588, 0.02], size: [0.34, 0.02, 0.34], glow: 'eye', power: 0.9 },
    0.5,
    0.5,
    14,
  );
  b.ring(iris, C.drownedEye, { at: [0, 0.6, 0.02], glow: 'eye', power: 1.4 }, 0.2, 0.04, 18);
  b.box(iris, C.outline, { at: [0, 0.605, 0.02], size: [0.07, 0.02, 0.3] });
  return b.build();
}

export function animateMaelstrom(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  // Still turning: the whirl fastest, the collar slow against it.
  nudge(p, MS.whirl, 0, 0, 0, 0, t * 0.6, 0);
  nudge(p, MS.teeth, 0, 0, 0, 0, t * 0.35, 0);
  nudge(p, MS.ring, 0, 0, 0, 0, -t * 0.08, 0);
  const breathe = 1 + 0.025 * Math.sin(t * 0.9 + 1);
  squash(p, MS.ribs, breathe, 1 / breathe, breathe);
  // The eye roves.
  nudge(
    p,
    MS.iris,
    0.06 * Math.sin(t * 0.7),
    0,
    0.06 * Math.sin(t * 0.53 + 1),
    0,
    0.4 * Math.sin(t * 0.3),
    0,
  );
  const pulse = 1 + 0.03 * Math.sin(t * 1.1);
  squash(p, MS.eye, pulse, pulse, pulse);
  // Pull: the eye dilates, the teeth whirl and close.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, MS.teeth, 0, -0.04 * r, 0, 0, Math.max(a.act, 0) * 3, 0);
  squash(p, MS.iris, 1 + 0.5 * w - 0.2 * r, 1, 1 + 0.5 * w - 0.2 * r);
  squash(p, MS.teeth, 1 - 0.12 * r, 1 + 0.15 * w, 1 - 0.12 * r);
  // The ribs open on the wind-up and clench on the pull.
  squash(p, MS.ribs, 1 + 0.08 * w - 0.1 * r, 1 + 0.06 * w - 0.08 * r, 1 + 0.08 * w - 0.1 * r);
  nudge(p, MS.whirl, 0, 0, 0, 0, Math.max(a.act, 0) * 4, 0);
  const h = jolt(a.hit);
  squash(p, MS.eye, 1 - 0.08 * h, 1 - 0.12 * h, 1 - 0.08 * h);
  squash(p, MS.ribs, 1 + 0.06 * h, 1 - 0.1 * h, 1 + 0.06 * h);
  squash(p, MS.iris, 1 - 0.4 * h, 1, 1 - 0.4 * h);
  out.glow[2] = 1 + 0.6 * w + 0.4 * r + 0.1 * Math.sin(t * 2);
}

// ── The Engine (2×2): the Maelstrom's second phase ─────────────────────────────────────────

const EN = { root: 0, drum: 1, gear: 2, core: 3, p0: 4, p1: 5, p2: 6 } as const;
const PYLON_A = [0.35, 0.35 + TAU / 3, 0.35 + (2 * TAU) / 3] as const;

/**
 * The Tempest Engine, cracked open: a riveted iron drum sunk in the bay floor, a great cog
 * turning on its lid round a brass core, and three copper coil pylons that call the strikes.
 * Its only light is the Drowned eye-glow in the core and the coil tips (counted as Signal).
 */
export function buildEngine(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const drum = b.joint('drum', root, 0, 0.15, 0);
  const gear = b.joint('gear', drum, 0, 0.34, 0);
  const core = b.joint('core', drum, 0, 0.32, 0);
  const pylons = [0, 1, 2].map((i) =>
    b.joint(`pylon${i}`, drum, Math.sin(PYLON_A[i]!) * 0.62, 0.34, Math.cos(PYLON_A[i]!) * 0.62),
  );

  // The drum: iron, banded in rust, sunk in a skirt of wreck and four buttress fins that give
  // the base a hard, cornered outline against the round tiles of the Maelstrom it was.
  b.lathe(
    drum,
    C.iron,
    [0.92, 0.0, 0.86, 0.05, 0.74, 0.1, 0.72, 0.28, 0.66, 0.32, 0.0, 0.32],
    { at: [0, 0, 0] },
    18,
  );
  b.ring(drum, C.rust, { at: [0, 0.12, 0] }, 0.74, 0.035, 18);
  b.ring(drum, C.rust, { at: [0, 0.26, 0] }, 0.72, 0.03, 18);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    b.box(drum, C.foeBody, {
      at: [Math.sin(a) * 0.96, 0.13, Math.cos(a) * 0.96],
      size: [0.12, 0.2, 0.4],
      rot: [0.3, a, 0],
    });
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.5;
    b.box(drum, i % 2 ? C.rust : C.iron, {
      at: [Math.sin(a) * 0.74, 0.2, Math.cos(a) * 0.74],
      size: [0.22, 0.16, 0.05],
      rot: [0.2 * (i % 2 ? 1 : -1), a, 0.12],
    });
  }
  barnacles(b, drum, 10, 0, 0.1, 0, 0.8, 0.08, 0.8, 3);
  // The gear: a brass ring of teeth on the lid, with three spokes.
  b.ring(gear, C.brass, { at: [0, 0.34, 0] }, 0.5, 0.05, 18);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.box(gear, C.brass, {
      at: [Math.sin(a) * 0.58, 0.34, Math.cos(a) * 0.58],
      size: [0.1, 0.08, 0.1],
      rot: [0, a, 0],
    });
  }
  for (let i = 0; i < 3; i++) {
    b.box(gear, C.iron, {
      at: [0, 0.34, 0],
      size: [0.96, 0.04, 0.06],
      rot: [0, (i / 3) * Math.PI, 0],
    });
  }
  // The core: a stepped copper tower, banded in brass, cracked open at the top on the eye.
  b.lathe(
    core,
    C.copper,
    [0.26, 0.0, 0.24, 0.1, 0.17, 0.14, 0.15, 0.28, 0.11, 0.32, 0.0, 0.32],
    { at: [0, 0.3, 0] },
    10,
  );
  b.ring(core, C.brass, { at: [0, 0.4, 0] }, 0.23, 0.03, 12);
  b.ring(core, C.brass, { at: [0, 0.58, 0] }, 0.14, 0.025, 10);
  b.ball(
    core,
    C.drownedEye,
    { at: [0, 0.68, 0], size: [0.22, 0.18, 0.22], glow: 'eye', power: 1.2 },
    1,
  );
  b.box(core, C.outline, { at: [0, 0.77, 0.0], size: [0.04, 0.02, 0.16] });
  // Three coil pylons, tapered copper wound with brass, tipped with eye-glow; an iron strut
  // runs from each down to the core's collar.
  for (let i = 0; i < 3; i++) {
    const j = pylons[i]!;
    const a = PYLON_A[i]!;
    const px = Math.sin(a) * 0.62;
    const pz = Math.cos(a) * 0.62;
    b.cyl(j, C.iron, { at: [px, 0.34, pz], size: [0.24, 0.06, 0.24] }, 0.5, 0.5, 8);
    b.cyl(j, C.copper, { at: [px, 0.54, pz], size: [0.15, 0.38, 0.15] }, 0.3, 0.5, 8);
    for (let k = 0; k < 4; k++) {
      const d = 0.2 - k * 0.02;
      b.cyl(j, C.brass, { at: [px, 0.42 + k * 0.08, pz], size: [d, 0.035, d] }, 0.5, 0.5, 8);
    }
    b.tube(
      j,
      C.iron,
      [px * 0.92, 0.7, pz * 0.92, px * 0.6, 0.74, pz * 0.6, px * 0.25, 0.62, pz * 0.25],
      0.025,
      { at: [0, 0, 0] },
      4,
    );
    b.ball(j, C.drownedEye, { at: [px, 0.78, pz], size: 0.12, glow: 'eye', power: 1.5 }, 1);
  }
  return b.build();
}

export function animateEngine(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  // The cog grinds round; the pylons pump in turn; the drum shudders.
  nudge(p, EN.gear, 0, 0, 0, 0, t * 0.5, 0);
  nudge(p, EN.drum, 0, 0.006 * Math.sin(t * 13), 0, 0, 0, 0.006 * Math.sin(t * 7));
  const pumps = [EN.p0, EN.p1, EN.p2] as const;
  for (let i = 0; i < 3; i++)
    nudge(p, pumps[i]!, 0, 0.03 * Math.max(0, Math.sin(t * 2.2 + (i * TAU) / 3)), 0);
  // Strikes: the pylons rise and the core flares, then they slam down.
  const w = windup(a.act);
  const r = release(a.act);
  for (let i = 0; i < 3; i++) nudge(p, pumps[i]!, 0, 0.08 * w - 0.05 * r, 0);
  nudge(p, EN.gear, 0, 0, 0, 0, Math.max(a.act, 0) * 5, 0);
  squash(p, EN.core, 1 + 0.15 * w, 1 + 0.2 * w - 0.1 * r, 1 + 0.15 * w);
  const h = jolt(a.hit);
  nudge(p, EN.drum, 0.03 * h, -0.02 * h, 0, 0, 0, 0.08 * h);
  out.glow[2] = 1 + 0.8 * w + 0.5 * r + 0.15 * Math.sin(t * 3);
}
