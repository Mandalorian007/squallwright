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
 * - Maelstrom (2×2): a toothed eye that fills its ring.
 */
import { type ModelBuilder as B, ModelBuilder, type ModelDef } from './build';
import { UNIT_HEX as C } from './colors';
import { type AnimIn, type AnimOut, jolt, nudge, release, resetPose, squash, windup } from './pose';

const TAU = Math.PI * 2;
const EYE = 1.3;

/** A scatter of barnacles (bone cones and nubs) on a curved shell, deterministic. */
function barnacles(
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
): void {
  for (let i = 0; i < n; i++) {
    const u = ((i * 0.618 + seed * 0.31) % 1) * TAU;
    const v = 0.25 + 0.6 * (((i * 0.382 + seed * 0.17) % 1) * 0.9);
    const x = cx + Math.sin(u) * Math.sin(v * 1.4) * rx;
    const z = cz + Math.cos(u) * Math.sin(v * 1.4) * rz;
    const y = cy + Math.cos(v * 1.4) * ry;
    const s = 0.03 + 0.02 * ((i * 5 + seed) % 3);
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

  b.ball(body, C.drownedBody, { at: [0, 0.13, 0], size: [0.5, 0.2, 0.6] });
  // Wreck-plate: two overlapping bone plates with an iron seam and rivets.
  b.ball(body, C.bone, { at: [0, 0.2, -0.05], size: [0.56, 0.2, 0.5] });
  b.ball(body, C.bone, { at: [0, 0.18, 0.13], size: [0.46, 0.16, 0.28], rot: [0.25, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.27, -0.02], size: [0.04, 0.05, 0.46] });
  b.box(body, C.rust, { at: [0, 0.235, 0.1], size: [0.4, 0.03, 0.04], rot: [0.25, 0, 0] });
  barnacles(b, body, 5, 0, 0.18, -0.08, 0.24, 0.1, 0.22, 1);
  // Head and eye stalks.
  b.ball(body, C.drownedBody, { at: [0, 0.15, 0.25], size: [0.22, 0.12, 0.14] });
  for (const x of [-0.06, 0.06]) {
    b.cyl(
      stalks,
      C.drownedBody,
      { at: [x, 0.27, 0.21], size: [0.025, 0.15, 0.025], rot: [0.3, 0, x * 3] },
      0.5,
      0.5,
      4,
    );
    b.ball(
      stalks,
      C.drownedEye,
      { at: [x * 1.5, 0.35, 0.235], size: 0.05, glow: 'eye', power: EYE },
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
      C.drownedBody,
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
        C.drownedBody,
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

  b.ball(body, C.drownedBody, { at: [0, 0.14, 0.04], size: [0.46, 0.22, 0.46] });
  b.ball(body, C.bone, { at: [0, 0.17, 0.17], size: [0.38, 0.16, 0.22], rot: [0.4, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.2, 0.25], size: [0.3, 0.025, 0.04], rot: [0.4, 0, 0] });
  for (const x of [-0.08, 0.08]) {
    b.ball(body, C.drownedEye, { at: [x, 0.16, 0.27], size: 0.045, glow: 'eye', power: EYE }, 0);
  }
  // The bile sac: bulging, banded, wider than it is tall.
  b.ball(sac, C.bile, { at: [0, 0.32, -0.08], size: [0.48, 0.34, 0.44] });
  b.ring(sac, C.drownedBody, { at: [0, 0.3, -0.08], size: [1, 1, 0.92] }, 0.235, 0.015, 14);
  b.ring(sac, C.drownedBody, { at: [0, 0.39, -0.08], size: [1, 1, 0.92] }, 0.185, 0.013, 14);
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
        C.drownedBody,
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

  b.ball(hull, C.drownedBody, { at: [0, 0.12, 0], size: [0.72, 0.16, 0.8] });
  // The hull: keel up, strakes along its sides, crusted with barnacles.
  b.ball(hull, C.bone, { at: [0, 0.2, 0], size: [0.84, 0.48, 0.88] }, 1);
  for (const [y, w] of [
    [0.17, 0.85],
    [0.29, 0.72],
  ] as const) {
    b.ring(hull, C.rust, { at: [0, y, 0], size: [1, 1, 1.05] }, w / 2, 0.018, 16);
  }
  b.box(hull, C.wood, { at: [0, 0.43, -0.02], size: [0.06, 0.05, 0.72] });
  b.box(hull, C.iron, { at: [0, 0.45, 0.33], size: [0.05, 0.08, 0.06], rot: [0.5, 0, 0] });
  barnacles(b, hull, 9, 0, 0.22, -0.02, 0.36, 0.22, 0.4, 2);
  // A low head under the bow rim.
  b.ball(head, C.drownedBody, { at: [0, 0.12, 0.37], size: [0.3, 0.14, 0.16] });
  for (const x of [-0.08, 0.08]) {
    b.ball(head, C.drownedEye, { at: [x, 0.14, 0.44], size: 0.05, glow: 'eye', power: EYE }, 0);
  }
  // Four thick legs, braced like an anchor.
  for (const sx of [-1, 1]) {
    for (const z of [-0.22, 0.2]) {
      b.cyl(
        legs,
        C.drownedBody,
        { at: [sx * 0.36, 0.06, z], size: [0.1, 0.16, 0.1], rot: [0, 0, sx * 0.6] },
        0.45,
        0.6,
        5,
      );
      b.ball(legs, C.iron, { at: [sx * 0.41, 0.02, z], size: [0.11, 0.05, 0.12] }, 0);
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
    C.drownedBody,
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
      C.drownedBody,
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
    C.drownedBody,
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
  b.ball(head, C.drownedBody, { at: [0, 0.46, 0.1], size: [0.13, 0.1, 0.08] });
  for (const x of [-0.035, 0.035]) {
    b.ball(head, C.drownedEye, { at: [x, 0.47, 0.135], size: 0.035, glow: 'eye', power: EYE }, 0);
  }
  // Long arms, raised to sing the water up.
  for (const [j, sx] of [
    [armL, -1],
    [armR, 1],
  ] as const) {
    b.tube(
      j,
      C.drownedBody,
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

// ── The Maelstrom (2×2) ──────────────────────────────────────────────────────────────────────

const MS = { root: 0, ring: 1, teeth: 2, eye: 3, iris: 4 } as const;

export function buildMaelstrom(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const ring = b.joint('ring', root, 0, 0.1, 0);
  const teeth = b.joint('teeth', ring, 0, 0.15, 0);
  const eye = b.joint('eye', root, 0, 0.3, 0);
  const iris = b.joint('iris', eye, 0, 0.3, 0);

  // The ring: a wreck-plate collar round the mouth.
  b.ring(ring, C.drownedBody, { at: [0, 0.12, 0] }, 0.74, 0.16, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.box(ring, i % 3 === 0 ? C.rust : C.iron, {
      at: [Math.sin(a) * 0.8, 0.2, Math.cos(a) * 0.8],
      size: [0.34, 0.16, 0.06],
      rot: [-0.55, a, 0.08 * ((i % 3) - 1)],
    });
  }
  barnacles(b, ring, 10, 0, 0.12, 0, 0.82, 0.12, 0.82, 5);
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
  b.ball(eye, C.drownedBody, { at: [0, 0.3, 0], size: [1.02, 0.6, 1.02] }, 2);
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
  // Still turning.
  nudge(p, MS.teeth, 0, 0, 0, 0, t * 0.35, 0);
  nudge(p, MS.ring, 0, 0, 0, 0, -t * 0.08, 0);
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
  const h = jolt(a.hit);
  squash(p, MS.eye, 1 - 0.08 * h, 1 - 0.12 * h, 1 - 0.08 * h);
  squash(p, MS.iris, 1 - 0.4 * h, 1, 1 - 0.4 * h);
  out.glow[2] = 1 + 0.6 * w + 0.4 * r + 0.1 * Math.sin(t * 2);
}
