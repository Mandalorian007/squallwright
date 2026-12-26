/**
 * The three region bosses (docs/archive/workstreams/bosses.md, D-026). Each keeps the Drowned law: low,
 * wide and shelled over a dark body, lit only by Signal eye-glow (D-010).
 *
 * - The Dredger (size 1): a barge-hulled creature with a bucket ladder at its bow and a gantry
 *   mast crowned with bone spikes and one eye: the only size-1 boss, so it stands tallest of the
 *   small Drowned.
 * - The Anchor (size 2): a Shellback grown huge, barnacled, with two ship's anchors, one at its
 *   bow and one at its stern, both chained to its keel: it throws its chain both ways along its
 *   line. `ANCHOR_CHAIN_POINTS` are where the two chains leave (fore, then aft).
 * - The Choir singer (size 1): a tall, thin, hooded Tidecaller in a frosted pool, its hood
 *   tipped back and its mouth open to the sky. The Choir sways together on the shared clock.
 *
 * Wounded (hp × 2 ≤ maxHp, `AnimIn.wounded` eased 0..1): each leans, its signal dims and
 * falters, and a crack shows (a crack joint scaled up out of the shell from inside).
 */
import { torus } from '@thunderclap-engine/engine/geom';
import { type ModelBuilder as B, ModelBuilder, type ModelDef } from './build';
import { UNIT_HEX as C, lin4 } from './colors';
import { barnacles } from './drowned';
import { type AnimIn, type AnimOut, jolt, nudge, release, resetPose, squash, windup } from './pose';

const TAU = Math.PI * 2;
const EYE = 1.7;

/** A crack joint's scale: hidden inside the shell at 0.3, on its surface at 1. */
const crackScale = (w: number): number => 0.3 + 0.7 * w;

/** A wounded boss's signal: dimmer, and it falters. */
const falter = (t: number, w: number): number =>
  1 - w * (0.35 + 0.3 * Math.max(0, Math.sin(t * 7.3) * Math.sin(t * 2.9)));

/** A jagged crack of outline-dark bars across a surface, from `from` along (dx, dy, dz). */
function crack(
  b: B,
  j: number,
  from: readonly [number, number, number],
  steps: readonly (readonly [number, number, number])[],
): void {
  let x = from[0];
  let y = from[1];
  let z = from[2];
  for (const [dx, dy, dz] of steps) {
    const len = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.asin(dy / len);
    b.box(j, C.outline, {
      at: [x + dx / 2, y + dy / 2, z + dz / 2],
      size: [0.022, 0.022, len + 0.02],
      rot: [pitch, yaw, 0],
    });
    x += dx;
    y += dy;
    z += dz;
  }
}

// ── The Dredger ──────────────────────────────────────────────────────────────────────────────

const DR = {
  root: 0,
  hull: 1,
  legs: 2,
  boom: 3,
  buckets: 4,
  mast: 5,
  crown: 6,
  drips: 7,
  crack: 8,
} as const;

/** The bucket ladder: from its sprocket at the bow down and forward to the scoop. */
const LADDER_TOP = [0.12, 0.42, 0.05] as const;
const LADDER_DY = -0.36;
const LADDER_DZ = 0.29;
const LADDER_LEN = Math.hypot(LADDER_DY, LADDER_DZ);
const LADDER_PITCH = Math.atan2(-LADDER_DY, LADDER_DZ);
const LDY = LADDER_DY / LADDER_LEN;
const LDZ = LADDER_DZ / LADDER_LEN;
const BUCKET_GAP = 0.1;

/**
 * calm15 (panel: in grey the Dredger was the darkest thing on the board, a near-black barge): its
 * materials lifted into the units' bright band. The iron, rust plate and deck that the small
 * Drowned use as dark trim are most of this boss's body, so here they are pale weathered tones:
 * steel, a dusty mauve plate (never the threat's orange-red) and bleached planks. Its body and
 * eyes stay the Drowned's violet and lilac.
 */
const DREDGER_HEX = {
  ...C,
  iron: '#aab4b9',
  rust: '#b99c96',
  wood: '#b3a184',
  rope: '#cbbb94',
} as const;

export function buildDredger(): ModelDef {
  // The lifted palette for this model only (the module's `crack` keeps the ink outline).
  const C = DREDGER_HEX;
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const hull = b.joint('hull', root, 0, 0.22, 0);
  const legs = b.joint('legs', root, 0, 0.1, 0);
  const boom = b.joint('boom', hull, LADDER_TOP[0], LADDER_TOP[1], LADDER_TOP[2]);
  const buckets = b.joint('buckets', boom, LADDER_TOP[0], LADDER_TOP[1], LADDER_TOP[2]);
  const mast = b.joint('mast', hull, 0, 0.38, -0.17);
  const crown = b.joint('crown', mast, 0, 0.58, -0.17);
  const drips = b.joint('drips', hull, 0, 0.17, 0);
  const crk = b.joint('crack', hull, 0, 0.28, -0.04);

  // The hull: a dark belly under an iron barge, a diamond bow, a plank deck, wreck-plate sides.
  b.ball(hull, C.drownedBody, { at: [0, 0.17, -0.02], size: [0.56, 0.16, 0.66] });
  b.box(hull, C.iron, { at: [0, 0.28, -0.06], size: [0.5, 0.18, 0.5] });
  b.box(hull, C.iron, { at: [0, 0.28, 0.17], size: [0.3, 0.18, 0.3], rot: [0, Math.PI / 4, 0] });
  b.box(hull, C.rust, { at: [0, 0.225, -0.06], size: [0.53, 0.045, 0.53] });
  b.box(hull, C.rust, {
    at: [0, 0.225, 0.17],
    size: [0.33, 0.045, 0.33],
    rot: [0, Math.PI / 4, 0],
  });
  b.box(hull, C.wood, { at: [0, 0.375, -0.06], size: [0.44, 0.03, 0.46] });
  for (const sx of [-1, 1]) {
    b.ball(hull, C.bone, { at: [sx * 0.25, 0.29, -0.08], size: [0.1, 0.2, 0.44] });
    b.box(hull, C.iron, { at: [sx * 0.24, 0.39, -0.28], size: [0.05, 0.05, 0.05] });
  }
  barnacles(b, hull, 7, 0, 0.27, -0.06, 0.27, 0.1, 0.28, 7);
  // A low head under the bow, left of the ladder: a jaw of bone and two eyes.
  b.ball(hull, C.drownedBody, { at: [-0.08, 0.2, 0.3], size: [0.24, 0.14, 0.14] });
  b.box(hull, C.bone, { at: [-0.08, 0.15, 0.34], size: [0.2, 0.03, 0.06] });
  for (const x of [-0.14, -0.04]) {
    b.ball(hull, C.drownedEye, { at: [x, 0.23, 0.36], size: 0.065, glow: 'eye', power: EYE }, 0);
  }

  // The bucket ladder: two iron rails, a sprocket at the top, a toothed scoop at the foot.
  for (const dx of [-0.05, 0.05]) {
    b.box(boom, C.iron, {
      at: [LADDER_TOP[0] + dx, LADDER_TOP[1] + LADDER_DY / 2, LADDER_TOP[2] + LADDER_DZ / 2],
      size: [0.025, 0.03, LADDER_LEN],
      rot: [LADDER_PITCH, 0, 0],
    });
  }
  b.cyl(
    boom,
    C.rust,
    {
      at: [LADDER_TOP[0], LADDER_TOP[1], LADDER_TOP[2]],
      size: [0.09, 0.14, 0.09],
      rot: [0, 0, Math.PI / 2],
    },
    0.5,
    0.5,
    8,
  );
  const sx = LADDER_TOP[0];
  const fy = LADDER_TOP[1] + LADDER_DY;
  const fz = LADDER_TOP[2] + LADDER_DZ;
  b.box(boom, C.rust, { at: [sx, fy + 0.03, fz - 0.01], size: [0.16, 0.1, 0.1], rot: [0.3, 0, 0] });
  for (const dx of [-0.05, 0, 0.05]) {
    b.cyl(
      boom,
      C.bone,
      { at: [sx + dx, fy - 0.01, fz + 0.04], size: [0.035, 0.07, 0.035], rot: [2.3, 0, 0] },
      0,
      0.5,
      4,
    );
  }
  // The buckets run down the ladder (the animator slides them one gap and wraps).
  for (let k = 0; k < 4; k++) {
    const s = 0.06 + k * BUCKET_GAP;
    b.box(buckets, k % 2 ? C.rust : C.iron, {
      at: [sx, LADDER_TOP[1] + LDY * s + LDZ * 0.035, LADDER_TOP[2] + LDZ * s - LDY * 0.035],
      size: [0.075, 0.05, 0.06],
      rot: [LADDER_PITCH, 0, 0],
    });
  }

  // The gantry mast: an iron pole and a yard, stays to the deck and a hoist to the ladder.
  b.cyl(mast, C.iron, { at: [0, 0.48, -0.17], size: [0.05, 0.22, 0.05] }, 0.4, 0.5, 6);
  b.box(mast, C.wood, { at: [0, 0.53, -0.17], size: [0.34, 0.03, 0.03] });
  for (const sx2 of [-1, 1]) {
    b.tube(
      mast,
      C.rope,
      [sx2 * 0.16, 0.53, -0.17, sx2 * 0.2, 0.39, -0.29],
      0.008,
      { at: [0, 0, 0] },
      4,
    );
  }
  b.tube(
    mast,
    C.rope,
    [0, 0.56, -0.15, 0.06, 0.5, 0.0, sx, 0.33, 0.14],
    0.008,
    { at: [0, 0, 0] },
    4,
  );
  // The crown: a bone ring with five spikes round one lookout eye.
  b.ring(crown, C.bone, { at: [0, 0.58, -0.17] }, 0.08, 0.018, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    b.cyl(
      crown,
      i % 2 ? C.bone : C.whitewash,
      {
        at: [Math.sin(a) * 0.085, 0.61, -0.17 + Math.cos(a) * 0.085],
        size: [0.03, 0.065, 0.03],
        rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
      },
      0,
      0.5,
      4,
    );
  }
  b.ball(crown, C.drownedEye, { at: [0, 0.6, -0.17], size: 0.08, glow: 'eye', power: EYE }, 0);

  // Drips off the hull's lip.
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -0.24 + Math.floor(i / 2) * 0.17;
    b.ball(drips, C.gale, { at: [side * 0.27, 0.15, z], size: [0.025, 0.05, 0.025] }, 0);
  }

  // Legs: four short, thick crab legs under the barge.
  for (const lx of [-1, 1]) {
    for (const z of [-0.2, 0.12]) {
      b.cyl(
        legs,
        C.drownedBody,
        { at: [lx * 0.26, 0.08, z], size: [0.06, 0.2, 0.06], rot: [0, 0, lx * 0.9] },
        0.45,
        0.6,
        5,
      );
      b.ball(legs, C.iron, { at: [lx * 0.33, 0.025, z], size: [0.07, 0.04, 0.08] }, 0);
    }
  }

  // The crack: across both bone sides and the deck.
  for (const s2 of [-1, 1]) {
    crack(
      b,
      crk,
      [s2 * 0.3, 0.34, -0.22],
      [
        [0, -0.05, 0.07],
        [0, 0.03, 0.06],
        [0, -0.06, 0.08],
      ],
    );
  }
  crack(
    b,
    crk,
    [-0.15, 0.395, -0.2],
    [
      [0.08, 0, 0.06],
      [0.05, 0, 0.1],
      [0.1, 0, 0.04],
    ],
  );
  return b.build();
}

export function animateDredger(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const w0 = a.wounded;
  // Idle: the barge rides a slow swell, the ladder swings, the buckets run.
  nudge(
    p,
    DR.hull,
    0,
    0.008 * Math.sin(t * 1.1),
    0,
    0.02 * Math.sin(t * 0.9),
    0,
    0.025 * Math.sin(t * 0.7),
  );
  nudge(p, DR.boom, 0, 0, 0, 0.04 * Math.sin(t * 0.8), 0, 0);
  nudge(p, DR.mast, 0, 0, 0, 0.03 * Math.sin(t * 0.9 + 1), 0, 0.04 * Math.sin(t * 0.6));
  nudge(p, DR.crown, 0, 0, 0, 0, t * 0.4, 0);
  const run = (t * 0.07 * (1 - 0.5 * w0) + Math.max(a.act, 0) * 0.3) % BUCKET_GAP;
  nudge(p, DR.buckets, 0, LDY * run, LDZ * run);
  // Drips: they stretch, fall a little and start over.
  const d = (t * 0.8) % 1;
  nudge(p, DR.drips, 0, -0.05 * d * d, 0);
  squash(p, DR.drips, 1, 0.6 + 0.8 * d, 1);
  // Walk: crab legs scuttle and the hull rocks.
  const sc = Math.sin(a.stride);
  nudge(p, DR.legs, 0, 0.014 * Math.abs(sc) * g, 0, 0, 0.18 * sc * g, 0);
  nudge(p, DR.hull, 0, 0.014 * Math.abs(Math.cos(a.stride)) * g, 0, 0, 0, 0.07 * sc * g);
  // Dig: rear back and hoist the ladder, then drive it down and forward.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, DR.hull, 0, 0.02 * w, -0.03 * w + 0.05 * r, -0.18 * w + 0.12 * r, 0, 0);
  nudge(p, DR.boom, 0, 0.03 * w, 0, -0.6 * w + 0.25 * r, 0, 0);
  nudge(p, DR.mast, 0, 0, 0, -0.15 * w + 0.12 * r, 0, 0);
  const h = jolt(a.hit);
  nudge(p, DR.hull, 0, -0.02 * h, 0, -0.15 * h, 0, 0.14 * h);
  nudge(p, DR.mast, 0, 0, 0, -0.35 * h, 0, 0.2 * h);
  nudge(p, DR.boom, 0, 0, 0, 0.2 * h, 0, 0);
  // Wounded: it lists to one side, the mast leans further, the crack opens.
  nudge(p, DR.hull, 0, -0.015 * w0, 0, 0.05 * w0, 0, 0.13 * w0);
  nudge(p, DR.mast, 0, 0, 0, -0.1 * w0, 0, 0.2 * w0);
  const c = crackScale(w0);
  squash(p, DR.crack, c, c, c);
  out.glow[2] = (1 + 0.4 * w + 0.4 * r) * falter(t, w0);
}

// ── The Anchor (2×2) ─────────────────────────────────────────────────────────────────────────

const AN = {
  root: 0,
  shell: 1,
  head: 2,
  legs: 3,
  anchor: 4,
  anchorAft: 5,
  chain: 6,
  crack: 7,
} as const;

/**
 * The two anchors' crowns (model space, before scale): the bow anchor at the bow's left corner,
 * the stern anchor at the stern's right, the point mirror of it through the shell's centre.
 */
const ANC = [-0.64, 0.06, 0.7] as const;
const ANC_AFT = [0.64, 0.06, -0.76] as const;
/** The anchors' plane, along their arms: x turned 45° toward −z. */
const ARM_YAW = Math.PI / 4;
const AX = Math.cos(ARM_YAW);
const AZ = -Math.sin(ARM_YAW);
const RING_Y = 0.8;

type V3 = readonly [number, number, number];
/**
 * Where the Anchor's two drag chains leave its model: the rings at the tops of its anchors, in
 * model space (tile units, origin at the 2 × 2 footprint's centre, facing +z, before
 * `UNIT_SCALE`). `fore` is the bow anchor (toward its facing), `aft` the stern anchor (behind).
 * At runtime `UnitModels.chainPoint(id, out, end)` gives either in world space, posed.
 */
export const ANCHOR_CHAIN_POINTS: { readonly fore: V3; readonly aft: V3 } = {
  fore: [ANC[0], RING_Y, ANC[2]],
  aft: [ANC_AFT[0], RING_Y, ANC_AFT[2]],
};
/** The bow chain point (`ANCHOR_CHAIN_POINTS.fore`). */
export const ANCHOR_CHAIN_POINT: V3 = ANCHOR_CHAIN_POINTS.fore;
/** The joints each anchor hangs from, fore then aft. */
export const ANCHOR_CHAIN_JOINTS = { fore: 'anchor', aft: 'anchorAft' } as const;
export const ANCHOR_CHAIN_JOINT = ANCHOR_CHAIN_JOINTS.fore;

const DOME_R = 0.94;
const DOME_Y0 = 0.16;
const DOME_H = 0.66;
/** The shell's height at distance `r` from its axis. */
function domeY(r: number): number {
  const c = Math.min(1, Math.abs(r) / DOME_R);
  return DOME_Y0 + DOME_H * Math.sqrt(1 - c * c);
}
const SHELL_PROFILE: number[] = (() => {
  const out = [DOME_R - 0.04, 0.1];
  for (let i = 0; i <= 7; i++) {
    const t = (i / 7) * (Math.PI / 2);
    out.push(i === 7 ? 0 : DOME_R * Math.cos(t), DOME_Y0 + DOME_H * Math.sin(t));
  }
  return out;
})();
const KEEL_PATH: number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const z = -0.72 + (i / 8) * 1.44;
    out.push(0, domeY(z) + 0.015, z);
  }
  return out;
})();

/** A ship's anchor crowned at `c`: shank, wood stock, ring, curved arms and palms. */
function plantAnchor(b: B, anchor: number, c: V3): void {
  const [cx, cy, cz] = c;
  b.cyl(
    anchor,
    C.iron,
    { at: [cx, (cy + RING_Y) / 2, cz], size: [0.075, RING_Y - cy, 0.075] },
    0.4,
    0.5,
    6,
  );
  b.box(anchor, C.wood, {
    at: [cx, RING_Y - 0.1, cz],
    size: [0.44, 0.055, 0.055],
    rot: [0, ARM_YAW, 0],
  });
  for (const s of [-1, 1]) {
    b.ball(
      anchor,
      C.iron,
      { at: [cx + s * 0.22 * AX, RING_Y - 0.1, cz + s * 0.22 * AZ], size: 0.065 },
      0,
    );
  }
  b.ring(
    anchor,
    C.iron,
    { at: [cx, RING_Y + 0.035, cz], rot: [Math.PI / 2, ARM_YAW, 0] },
    0.045,
    0.014,
    10,
  );
  const arm: number[] = [];
  for (let k = 0; k <= 8; k++) {
    const u = -0.27 + (k / 8) * 0.54;
    arm.push(cx + u * AX, cy + 0.04 + 1.7 * u * u, cz + u * AZ);
  }
  b.tube(anchor, C.iron, arm, 0.035, { at: [0, 0, 0] }, 4);
  for (const s of [-1, 1]) {
    b.cyl(
      anchor,
      C.iron,
      {
        at: [cx + s * 0.27 * AX, cy + 0.17, cz + s * 0.27 * AZ],
        size: [0.13, 0.16, 0.05],
        rot: [0, ARM_YAW, -s * 0.6],
      },
      0,
      0.5,
      4,
    );
  }
  b.ball(anchor, C.rust, { at: [cx, cy + 0.04, cz], size: [0.1, 0.08, 0.1] }, 0);
  barnacles(b, anchor, 2, cx, 0.3, cz, 0.04, 0.2, 0.04, 2, 1.2);
}

/** Iron links along a path of x, y, z triples, about 0.1 apart, alternating their turn. */
function chainLinks(b: B, chain: number, path: readonly number[]): void {
  const pts: number[] = [];
  for (let i = 0; i + 3 < path.length; i += 3) {
    const [x0, y0, z0, x1, y1, z1] = path.slice(i, i + 6) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 0.1));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      pts.push(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f);
    }
  }
  for (let i = 0; i < pts.length / 3; i++) {
    const x = pts[i * 3]!;
    const y = pts[i * 3 + 1]!;
    const z = pts[i * 3 + 2]!;
    const nx = pts[i * 3 + 3] ?? path[path.length - 3]!;
    const nz = pts[i * 3 + 5] ?? path[path.length - 1]!;
    const yaw = Math.atan2(nx - x, nz - z);
    b.geo(chain, torus({ radius: 0.04, tube: 0.013, segments: [3, 4], color: lin4(C.iron) }), {
      at: [x, y, z],
      size: [0.75, 1, 1.25],
      rot: [i % 2 ? Math.PI / 2 : 0, yaw, i % 2 ? 0 : 0.3],
    });
  }
}

export function buildAnchor(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const shell = b.joint('shell', root, 0, 0.3, 0);
  const head = b.joint('head', shell, 0, 0.2, 0.74);
  const legs = b.joint('legs', root, 0, 0.12, 0);
  const anchor = b.joint(ANCHOR_CHAIN_JOINTS.fore, shell, ANC[0], ANC[1], ANC[2]);
  const anchorAft = b.joint(ANCHOR_CHAIN_JOINTS.aft, shell, ANC_AFT[0], ANC_AFT[1], ANC_AFT[2]);
  const chain = b.joint('chain', shell, 0, 0.8, -0.1);
  const crk = b.joint('crack', shell, 0.1, 0.4, -0.05);

  // The body under it, then the great shell: keel up, strakes, wreck plates, barnacle crust.
  b.ball(shell, C.drownedBody, { at: [0, 0.17, 0], size: [1.62, 0.3, 1.66] }, 1);
  // A low dome, not a drum: a quarter ellipse from the rim (y 0.16) to the crown (y 0.82).
  b.lathe(shell, C.bone, SHELL_PROFILE, { at: [0, 0, -0.05], size: [1, 1, 0.98] }, 14);
  b.ring(shell, C.rust, { at: [0, 0.3, -0.05], size: [1, 1, 0.98] }, 0.92, 0.03, 22);
  b.ring(shell, C.rust, { at: [0, 0.56, -0.05], size: [1, 1, 0.98] }, 0.75, 0.025, 20);
  // The keel of a wreck, upturned along the ridge, with iron rivets either side.
  b.tube(shell, C.wood, KEEL_PATH, 0.045, { at: [0, 0, -0.05] }, 5);
  for (let i = 0; i < 4; i++) {
    const z = -0.5 + i * 0.3;
    const y = domeY(z) + 0.01;
    for (const x of [-0.09, 0.09]) {
      b.box(shell, C.iron, { at: [x, y, z - 0.05], size: [0.05, 0.04, 0.05] });
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2;
    b.box(shell, i % 3 === 0 ? C.rust : C.iron, {
      at: [Math.sin(a) * 0.9, 0.33, -0.04 + Math.cos(a) * 0.86],
      size: [0.3, 0.16, 0.05],
      rot: [-0.45, a, 0.1 * ((i % 3) - 1)],
    });
  }
  barnacles(b, shell, 11, 0, DOME_Y0, -0.05, DOME_R - 0.02, DOME_H, DOME_R - 0.04, 9, 2.2);
  // The head: wide and low under the bow rim, a bone brow, four eyes.
  b.ball(head, C.drownedBody, { at: [0.12, 0.2, 0.8], size: [0.62, 0.24, 0.3] });
  b.box(head, C.bone, { at: [0.12, 0.3, 0.86], size: [0.58, 0.05, 0.12], rot: [0.3, 0, 0] });
  for (const [x, y, s] of [
    [0.02, 0.23, 0.085],
    [0.22, 0.23, 0.085],
    [-0.1, 0.2, 0.065],
    [0.34, 0.2, 0.065],
  ] as const) {
    b.ball(head, C.drownedEye, { at: [x, y, 0.93], size: s, glow: 'eye', power: EYE }, 0);
  }
  // Four legs, splayed like pilings, with iron feet.
  for (const lx of [-1, 1]) {
    for (const z of [-0.6, 0.48]) {
      b.cyl(
        legs,
        C.drownedBody,
        { at: [lx * 0.76, 0.14, z], size: [0.22, 0.24, 0.24], rot: [0, 0, lx * 0.55] },
        0.4,
        0.6,
        6,
      );
      b.ball(legs, C.iron, { at: [lx * 0.84, 0.04, z], size: [0.24, 0.07, 0.26] }, 0);
    }
  }

  // The anchors, planted at bow and stern, each chained over the shell to the keel.
  plantAnchor(b, anchor, ANC);
  plantAnchor(b, anchorAft, ANC_AFT);
  chainLinks(b, chain, [
    ANC[0],
    RING_Y + 0.03,
    ANC[2],
    -0.45,
    0.72,
    0.46,
    -0.24,
    0.79,
    0.18,
    0,
    0.84,
    -0.06,
  ]);
  chainLinks(b, chain, [
    ANC_AFT[0],
    RING_Y + 0.03,
    ANC_AFT[2],
    0.45,
    0.72,
    -0.56,
    0.24,
    0.79,
    -0.28,
    0,
    0.84,
    -0.1,
  ]);
  b.ball(chain, C.iron, { at: [0, 0.84, -0.08], size: [0.12, 0.07, 0.12] }, 0);

  // The crack: across the shell's crown toward the camera side.
  crack(
    b,
    crk,
    [0.05, 0.775, 0.18],
    [
      [0.1, -0.02, 0.1],
      [0.06, -0.06, 0.16],
      [0.16, -0.08, 0.06],
      [0.1, -0.12, 0.14],
    ],
  );
  crack(
    b,
    crk,
    [0.21, 0.69, 0.44],
    [
      [-0.12, -0.08, 0.1],
      [-0.04, -0.1, 0.1],
    ],
  );
  return b.build();
}

export function animateAnchor(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const w0 = a.wounded;
  // Idle: a slow, huge breath; the head sways; the chain stirs.
  const br = Math.sin(t * 0.6);
  squash(p, AN.shell, 1 + 0.012 * br, 1 + 0.02 * br, 1 + 0.012 * br);
  nudge(p, AN.head, 0, 0.006 * br, 0.012 * Math.sin(t * 0.5), 0, 0.1 * Math.sin(t * 0.37), 0);
  nudge(p, AN.chain, 0, 0.005 * Math.sin(t * 1.3), 0, 0, 0, 0.02 * Math.sin(t * 0.9));
  nudge(p, AN.anchor, 0, 0, 0, 0, 0, 0.015 * Math.sin(t * 0.7));
  nudge(p, AN.anchorAft, 0, 0, 0, 0, 0, -0.015 * Math.sin(t * 0.7 + 1));
  // It never walks, but if pushed it shifts its weight.
  nudge(p, AN.legs, 0, 0.01 * a.gait, 0);
  // Drag: throw both anchors up and out, fore and aft along its line, then haul them home hard.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, AN.shell, 0, 0.03 * w, 0.04 * w - 0.07 * r, 0.1 * w - 0.12 * r, 0, 0);
  nudge(p, AN.anchor, 0, 0.12 * w - 0.03 * r, 0.06 * w, 0.25 * w - 0.1 * r, 0, -0.2 * w);
  nudge(p, AN.anchorAft, 0, 0.12 * w - 0.03 * r, -0.06 * w, -0.25 * w + 0.1 * r, 0, 0.2 * w);
  nudge(p, AN.chain, 0, 0.03 * w - 0.02 * r, 0, 0, 0, 0);
  nudge(p, AN.head, 0, 0, 0.06 * w - 0.04 * r, 0.15 * w, 0, 0);
  const h = jolt(a.hit);
  nudge(p, AN.shell, 0, -0.015 * h, 0, -0.05 * h, 0, 0.06 * h);
  nudge(p, AN.head, 0, -0.03 * h, -0.08 * h, 0, 0, 0);
  // Wounded: one side sags, the head hangs, the crack opens.
  nudge(p, AN.shell, 0, -0.02 * w0, 0, 0.04 * w0, 0, -0.06 * w0);
  nudge(p, AN.head, 0, -0.025 * w0, 0, 0.12 * w0, 0, 0);
  const c = crackScale(w0);
  squash(p, AN.crack, c, c, c);
  out.glow[2] = (1 + 0.5 * w + 0.4 * r) * falter(t, w0);
}

// ── The Choir singer ─────────────────────────────────────────────────────────────────────────

const CH = { root: 0, puddle: 1, body: 2, hood: 3, armL: 4, armR: 5, crack: 6 } as const;
const HOOD_PITCH = -0.5;

export function buildSinger(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  const puddle = b.joint('puddle', root, 0, 0, 0);
  const body = b.joint('body', root, 0, 0.02, 0);
  const hood = b.joint('hood', body, 0, 0.42, 0);
  const armL = b.joint('armL', body, -0.1, 0.39, 0.01);
  const armR = b.joint('armR', body, 0.1, 0.39, 0.01);
  const crk = b.joint('crack', hood, 0, 0.52, -0.04);

  // Its pool: dark water inside a bone kerb (the base ring that marks a boss at phone scale),
  // two ripple rings and a fringe of frost shards.
  b.cyl(puddle, C.tide, { at: [0, 0.012, 0], size: [0.8, 0.02, 0.76] }, 0.5, 0.5, 14);
  b.ring(puddle, C.bone, { at: [0, 0.02, 0], size: [1, 0.8, 0.95] }, 0.375, 0.022, 18);
  b.ring(puddle, C.gale, { at: [0, 0.025, 0], size: [1, 0.4, 0.94] }, 0.27, 0.008, 16);
  b.ring(puddle, C.gale, { at: [0, 0.022, 0], size: [1, 0.4, 0.94] }, 0.31, 0.006, 18);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.4;
    b.cyl(
      puddle,
      C.ice,
      {
        at: [Math.sin(a) * 0.375, 0.05, Math.cos(a) * 0.355],
        size: [0.05, 0.09 + 0.03 * (i % 3), 0.05],
        rot: [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4],
      },
      0,
      0.5,
      4,
    );
  }
  // A tall, thin robe rising from the water, a bone plate down its back, a choir ruff, and an
  // icicle hem.
  b.lathe(
    body,
    C.drownedBody,
    [0.23, 0.0, 0.21, 0.07, 0.16, 0.18, 0.125, 0.3, 0.1, 0.4, 0.06, 0.45],
    { at: [0, 0, 0] },
    10,
  );
  b.ball(body, C.bone, { at: [0, 0.27, -0.09], size: [0.22, 0.32, 0.12], rot: [-0.12, 0, 0] });
  b.box(body, C.iron, { at: [0, 0.27, -0.15], size: [0.025, 0.24, 0.03], rot: [-0.12, 0, 0] });
  // The ruff: a wide bone mantle over the shoulders, the widest line above the hem.
  b.lathe(body, C.bone, [0.19, 0.345, 0.17, 0.385, 0.09, 0.42], { at: [0, 0, 0] }, 10);
  b.ring(body, C.whitewash, { at: [0, 0.35, 0] }, 0.185, 0.018, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    b.cyl(
      body,
      C.ice,
      { at: [Math.sin(a) * 0.2, 0.06, Math.cos(a) * 0.2], size: [0.04, 0.09, 0.04] },
      0.5,
      0,
      4,
    );
  }
  barnacles(b, body, 3, 0, 0.25, -0.1, 0.1, 0.12, 0.06, 4, 0.8);
  // The hood: a tall bone cowl tipped back, the face and the open mouth turned to the sky.
  b.lathe(
    hood,
    C.bone,
    [0.12, 0.0, 0.14, 0.05, 0.13, 0.12, 0.1, 0.19, 0.055, 0.26, 0.0, 0.3],
    { at: [0, 0.4, -0.01], rot: [HOOD_PITCH, 0, 0] },
    8,
  );
  b.box(hood, C.iron, {
    at: [0, 0.53, -0.1],
    size: [0.02, 0.025, 0.16],
    rot: [HOOD_PITCH - 0.9, 0, 0],
  });
  b.ball(hood, C.drownedBody, {
    at: [0, 0.47, 0.085],
    size: [0.155, 0.14, 0.1],
    rot: [HOOD_PITCH, 0, 0],
  });
  // The mouth: a dark open ring with the signal deep in its throat, aimed up and forward.
  b.ring(hood, C.outline, { at: [0, 0.505, 0.115], rot: [0.75, 0, 0] }, 0.04, 0.012, 10);
  b.cyl(
    hood,
    C.drownedEye,
    { at: [0, 0.5, 0.11], size: [0.062, 0.02, 0.062], rot: [0.75, 0, 0], glow: 'eye', power: 1.3 },
    0.5,
    0.5,
    8,
  );
  for (const x of [-0.045, 0.045]) {
    b.ball(hood, C.drownedEye, { at: [x, 0.452, 0.135], size: 0.042, glow: 'eye', power: EYE }, 0);
  }
  // Long thin arms raised to the sky in a V, bone fingers spread: the Choir's sign.
  for (const [j, s] of [
    [armL, -1],
    [armR, 1],
  ] as const) {
    b.tube(
      j,
      C.drownedBody,
      [s * 0.1, 0.39, 0.01, s * 0.21, 0.46, 0.03, s * 0.3, 0.57, 0.05],
      0.03,
      { at: [0, 0, 0] },
      5,
    );
    for (const f of [-1, 0, 1]) {
      b.cyl(
        j,
        C.bone,
        {
          at: [s * (0.315 + f * 0.018), 0.61, 0.05 + f * 0.02],
          size: [0.028, 0.08, 0.028],
          rot: [-f * 0.25, 0, -s * (0.5 + f * 0.15)],
        },
        0,
        0.5,
        4,
      );
    }
  }
  // The crack: down the hood's back.
  crack(
    b,
    crk,
    [0.02, 0.63, -0.13],
    [
      [0.02, -0.04, 0.02],
      [-0.02, -0.04, 0.0],
      [0.03, -0.05, 0.03],
    ],
  );
  crack(
    b,
    crk,
    [0.06, 0.6, -0.04],
    [
      [0.03, -0.05, 0.03],
      [0.01, -0.05, 0.02],
    ],
  );
  return b.build();
}

export function animateSinger(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const w0 = a.wounded;
  // The Choir sways together: the shared clock, no per-unit phase, cut under reduced motion.
  const sway = Math.sin(a.world * 0.9) * a.motion;
  const hum = Math.sin(a.world * 1.8) * a.motion;
  nudge(p, CH.body, 0, 0.01 * hum, 0, 0.02 * hum, 0, 0.07 * sway);
  nudge(p, CH.hood, 0, 0, 0, -0.06 * hum, 0, -0.03 * sway);
  squash(p, CH.hood, 1 + 0.03 * hum, 1 - 0.02 * hum, 1 + 0.03 * hum);
  nudge(p, CH.armL, 0, 0, 0, 0, 0, -0.08 * sway + 0.04 * Math.sin(t * 1.3));
  nudge(p, CH.armR, 0, 0, 0, 0, 0, -0.08 * sway - 0.04 * Math.sin(t * 1.1));
  squash(p, CH.puddle, 1 + 0.03 * Math.sin(t * 2.2), 1, 1 + 0.03 * Math.sin(t * 2.2));
  // It never walks; a shove sinks it into its pool.
  nudge(p, CH.body, 0, -0.08 * a.gait, 0, 0.1 * a.gait, 0, 0);
  // Sing the flood: the hood tips back further, arms open wide, then the pool spreads.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, CH.body, 0, 0.04 * w + 0.03 * r, 0, -0.08 * w, 0, 0);
  nudge(p, CH.hood, 0, 0.02 * w, 0, -0.35 * w - 0.15 * r, 0, 0);
  squash(p, CH.hood, 1 + 0.1 * w, 1 + 0.12 * w, 1 + 0.1 * w);
  nudge(p, CH.armL, 0, 0.03 * w, 0, -0.3 * w, 0, -0.9 * w - 0.4 * r);
  nudge(p, CH.armR, 0, 0.03 * w, 0, -0.3 * w, 0, 0.9 * w + 0.4 * r);
  squash(p, CH.puddle, 1 + 0.3 * r, 1, 1 + 0.3 * r);
  const h = jolt(a.hit);
  nudge(p, CH.body, 0, -0.03 * h, 0, -0.25 * h, 0, 0.15 * h);
  nudge(p, CH.hood, 0, 0, 0, 0.3 * h, 0, 0);
  // Wounded: it bows and leans out of time, its song falters.
  nudge(p, CH.body, 0, -0.02 * w0, 0, 0.1 * w0, 0, 0.12 * w0);
  nudge(p, CH.hood, 0, 0, 0, 0.25 * w0, 0, 0);
  const c = crackScale(w0);
  squash(p, CH.crack, c, c, c);
  out.glow[2] = (1 + 0.15 * hum + 0.6 * w + 0.4 * r) * falter(t, w0);
}
