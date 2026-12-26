/**
 * The three wrights (docs/design.md, model notes). Tall and vertical, each carrying one
 * instrument; each casts with its own pose.
 *
 * - Wren: copper rod crowned with charge, sou'wester with brass goggles, charge jar cabled to the
 *   rod, mustard oilskin coat.
 * - Osric: sailcloth fan in a brass ring (a disc while he casts), barrel chest, rope sash,
 *   streaming scarf, rolled sleeves with an anchor tattoo, sailmaker's apron. The widest.
 * - Hesper: crook and fen lantern (the highest light on the board), curled hood, fur collar,
 *   veil, glowing eyes, layered slate-blue cloak with an icicle hem. The tallest.
 */
import { ModelBuilder, type ModelDef } from './build';
import { UNIT_HEX as C } from './colors';
import { type AnimIn, type AnimOut, jolt, nudge, release, resetPose, squash, windup } from './pose';

const HALF_PI = Math.PI / 2;

/**
 * Each wright stands on a flat disc in her identity colour, the same colour as the band on her
 * HUD card (PALETTE.wren / osric / hesper, D-023), so at phone size the board and the cards
 * agree on who is who (units4; critic3 tapped Osric for Wren). Matte and unlit: a material,
 * never a light. units14: no outline-coloured rim any more; the ink line every unit wears (x-ray
 * `heroEdge`) holds it off the ground, and the old rim doubled it into a dark ring.
 */
export const BASE_R = 0.33;
function identityBase(b: ModelBuilder, root: number, hex: string): void {
  b.cyl(root, hex, { at: [0, 0.008, 0], size: [BASE_R * 2, 0.016, BASE_R * 2] }, 0.5, 0.5, 20);
  b.ring(root, C.whitewash, { at: [0, 0.02, 0] }, BASE_R * 0.78, 0.016, 24);
}

// ── Wren ─────────────────────────────────────────────────────────────────────────────────────

const W = { root: 0, legL: 1, legR: 2, torso: 3, head: 4, armR: 5, armL: 6, rod: 7 } as const;

export function buildWren(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  identityBase(b, root, C.idWren);
  const legL = b.joint('legL', root, -0.07, 0.3, 0);
  const legR = b.joint('legR', root, 0.07, 0.3, 0);
  const torso = b.joint('torso', root, 0, 0.3, 0);
  const head = b.joint('head', torso, 0, 0.64, 0);
  const armR = b.joint('armR', torso, 0.15, 0.6, 0);
  const armL = b.joint('armL', torso, -0.15, 0.6, 0);
  const rod = b.joint('rod', armR, 0.19, 0.4, 0.06);

  for (const [j, x] of [
    [legL, -0.07],
    [legR, 0.07],
  ] as const) {
    b.box(j, C.leather, { at: [x, 0.05, 0.015], size: [0.09, 0.1, 0.14] });
    b.cyl(j, C.clothDark, { at: [x, 0.2, 0], size: [0.085, 0.22, 0.085] });
  }

  // The mustard oilskin coat, her colour at a glance.
  b.lathe(torso, C.mustard, [0.17, 0.13, 0.15, 0.3, 0.13, 0.46, 0.14, 0.58, 0.07, 0.66], {
    at: [0, 0, 0],
  });
  b.ring(torso, C.mustardDark, { at: [0, 0.14, 0] }, 0.168, 0.016);
  b.ring(torso, C.leather, { at: [0, 0.4, 0] }, 0.14, 0.018);
  b.box(torso, C.leather, { at: [0, 0.5, 0.125], size: [0.035, 0.3, 0.02], rot: [0.1, 0, 0.6] });
  b.ball(torso, C.brass, { at: [-0.04, 0.33, 0.148], size: 0.03 }, 0);
  b.ball(torso, C.brass, { at: [-0.04, 0.26, 0.152], size: 0.03 }, 0);
  b.cyl(torso, C.mustardDark, { at: [0, 0.635, 0], size: [0.17, 0.05, 0.17] }, 0.5, 0.55);
  // The charge jar on her back: a brass cage round a glowing core.
  b.cyl(torso, C.brass, { at: [0, 0.35, -0.17], size: [0.13, 0.03, 0.13] });
  b.cyl(torso, C.brass, { at: [0, 0.57, -0.17], size: [0.13, 0.03, 0.13] }, 0.3, 0.5);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.cyl(torso, C.brass, {
      at: [Math.sin(a) * 0.058, 0.46, -0.17 + Math.cos(a) * 0.058],
      size: [0.014, 0.21, 0.014],
    });
  }
  b.cyl(
    torso,
    C.charge,
    { at: [0, 0.46, -0.17], size: [0.09, 0.19, 0.09], glow: 'charge', power: 1.6 },
    0.5,
    0.5,
    8,
  );
  // Cable from the jar over her right shoulder.
  b.tube(
    torso,
    C.leather,
    [0, 0.59, -0.17, 0.08, 0.68, -0.13, 0.15, 0.66, -0.04, 0.17, 0.6, 0.02],
    0.014,
    { at: [0, 0, 0] },
  );

  // Head: face, sou'wester with its long back brim, brass goggles on the brim.
  b.ball(head, C.skin, { at: [0, 0.705, 0.01], size: 0.13 });
  b.ball(head, C.mustard, { at: [0, 0.775, -0.005], size: [0.15, 0.1, 0.15] });
  b.cyl(head, C.mustardDark, {
    at: [0, 0.755, -0.015],
    size: [0.26, 0.018, 0.27],
    rot: [-0.15, 0, 0],
  });
  b.box(head, C.mustardDark, {
    at: [0, 0.71, -0.13],
    size: [0.22, 0.014, 0.12],
    rot: [-0.55, 0, 0],
  });
  for (const x of [-0.034, 0.034]) {
    b.cyl(head, C.brass, {
      at: [x, 0.79, 0.068],
      size: [0.052, 0.024, 0.052],
      rot: [HALF_PI, 0, 0],
    });
    b.cyl(head, C.glass, {
      at: [x, 0.79, 0.082],
      size: [0.036, 0.008, 0.036],
      rot: [HALF_PI, 0, 0],
    });
  }
  b.box(head, C.leather, { at: [0, 0.79, 0.06], size: [0.03, 0.012, 0.012] });

  // Right arm and the rod.
  b.cyl(armR, C.mustard, {
    at: [0.168, 0.51, 0.025],
    size: [0.07, 0.2, 0.07],
    rot: [-0.15, 0, 0.12],
  });
  b.ball(armR, C.skin, { at: [0.185, 0.405, 0.055], size: 0.06 });
  b.cyl(rod, C.copper, { at: [0.19, 0.55, 0.06], size: [0.032, 0.94, 0.032] }, 0.5, 0.5, 6);
  b.ring(rod, C.leather, { at: [0.19, 0.43, 0.06] }, 0.022, 0.01, 8);
  b.ring(rod, C.copper, { at: [0.19, 1.0, 0.06] }, 0.03, 0.009, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.cyl(rod, C.copper, {
      at: [0.19 + Math.sin(a) * 0.026, 1.04, 0.06 + Math.cos(a) * 0.026],
      size: [0.012, 0.09, 0.012],
      rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
    });
  }
  b.ball(rod, C.charge, { at: [0.19, 1.07, 0.06], size: 0.07, glow: 'charge', power: 4 });

  b.cyl(armL, C.mustard, {
    at: [-0.168, 0.51, 0.01],
    size: [0.07, 0.2, 0.07],
    rot: [0.05, 0, -0.12],
  });
  b.ball(armL, C.skin, { at: [-0.185, 0.405, 0.02], size: 0.06 });
  return b.build();
}

export function animateWren(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const s = Math.sin(a.stride);
  const breathe = Math.sin(t * 1.7);
  squash(p, W.torso, 1, 1 + 0.012 * breathe * (1 - g), 1);
  nudge(p, W.head, 0, 0, 0, 0.04 * Math.sin(t * 0.9), 0.12 * Math.sin(t * 0.45), 0);
  nudge(p, W.armR, 0, 0, 0, 0.04 * Math.sin(t * 1.3), 0, 0);
  // Walk.
  nudge(p, W.root, 0, 0.022 * Math.abs(Math.cos(a.stride)) * g, 0, 0.08 * g, 0, 0);
  nudge(p, W.legL, 0, 0, 0, 0.55 * s * g, 0, 0);
  nudge(p, W.legR, 0, 0, 0, -0.55 * s * g, 0, 0);
  nudge(p, W.armL, 0, 0, 0, -0.45 * s * g, 0, 0);
  nudge(p, W.armR, 0, 0, 0, 0.18 * s * g, 0, 0);
  // Bolt: raise the rod overhead, then drive its crown at the target.
  const w = windup(a.act);
  const r = release(a.act);
  const lift = 2.3 * w + 1.7 * r;
  nudge(p, W.armR, 0, 0, 0, -0.7 * r, 0, lift);
  nudge(p, W.rod, 0, 0, 0, 1.0 * r, 0, -lift * 0.92);
  nudge(p, W.torso, 0, 0, 0, -0.1 * w + 0.2 * r, 0, 0.06 * w);
  nudge(p, W.legL, 0, 0, 0, -0.15 * r, 0, 0);
  nudge(p, W.legR, 0, 0, 0, 0.3 * r, 0, 0);
  nudge(p, W.armL, 0, 0, 0, -0.3 * w, 0, -0.5 * w - 0.3 * r);
  // Hit: rocked back.
  const h = jolt(a.hit);
  nudge(p, W.torso, 0, 0, 0, -0.35 * h, 0, 0);
  nudge(p, W.head, 0, 0, 0, -0.3 * h, 0, 0);
  nudge(p, W.armR, 0, 0, 0, 0, 0, 0.5 * h);
  nudge(p, W.armL, 0, 0, 0, 0, 0, -0.5 * h);
  // The rod never quite stops humming; it blazes as she casts.
  out.glow[1] = 1 + 0.12 * Math.sin(t * 13) * Math.sin(t * 7.3) + 1.6 * w + 2.4 * r;
}

// ── Osric ────────────────────────────────────────────────────────────────────────────────────

const O = {
  root: 0,
  legL: 1,
  legR: 2,
  torso: 3,
  head: 4,
  armR: 5,
  armL: 6,
  fan: 7,
  blur: 8,
  scarf: 9,
  scarfTail: 10,
} as const;
/** Osric stands a little left of centre so the fan stays on his own tile. */
const OX = -0.1;
const FAN = [0.36 + OX, 0.52, 0.08] as const;
const FAN_R = 0.185;

export function buildOsric(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  identityBase(b, root, C.idOsric);
  const legL = b.joint('legL', root, OX - 0.09, 0.28, 0);
  const legR = b.joint('legR', root, OX + 0.09, 0.28, 0);
  const torso = b.joint('torso', root, OX, 0.28, 0);
  const head = b.joint('head', torso, OX, 0.66, 0);
  const armR = b.joint('armR', torso, OX + 0.2, 0.58, 0);
  const armL = b.joint('armL', torso, OX - 0.2, 0.58, 0);
  const fan = b.joint('fan', armR, FAN[0], FAN[1], FAN[2]);
  const blur = b.joint('blur', armR, FAN[0], FAN[1], FAN[2]);
  const scarf = b.joint('scarf', torso, OX - 0.06, 0.64, -0.08);
  const scarfTail = b.joint('scarfTail', scarf, OX - 0.17, 0.6, -0.3);

  for (const [j, x] of [
    [legL, OX - 0.09],
    [legR, OX + 0.09],
  ] as const) {
    b.box(j, C.leather, { at: [x, 0.05, 0.02], size: [0.115, 0.1, 0.16] });
    b.cyl(j, C.clothDark, { at: [x, 0.19, 0], size: [0.115, 0.2, 0.115] }, 0.5, 0.45);
  }

  // Barrel chest, apron, rope sash.
  b.cyl(torso, C.clothDark, { at: [OX, 0.31, 0], size: [0.31, 0.12, 0.27] });
  b.ball(torso, C.cloth, { at: [OX, 0.47, 0], size: [0.42, 0.38, 0.33] });
  b.box(torso, C.canvas, { at: [OX, 0.31, 0.13], size: [0.27, 0.34, 0.025], rot: [-0.1, 0, 0] });
  b.box(torso, C.canvas, { at: [OX, 0.5, 0.155], size: [0.17, 0.1, 0.02], rot: [-0.3, 0, 0] });
  b.ring(
    torso,
    C.rope,
    { at: [OX, 0.47, 0], rot: [0, 0, 0.6], size: [1, 1, 0.82] },
    0.205,
    0.024,
    14,
  );
  b.ball(torso, C.rope, { at: [OX + 0.15, 0.32, 0.1], size: 0.06 }, 0);
  b.tube(
    torso,
    C.rope,
    [OX + 0.15, 0.31, 0.11, OX + 0.17, 0.22, 0.12, OX + 0.16, 0.15, 0.12],
    0.014,
    {
      at: [0, 0, 0],
    },
  );
  b.cyl(torso, C.skin, { at: [OX, 0.645, 0], size: [0.1, 0.05, 0.1] });
  // The scarf's knot round the neck, in his colour.
  b.ring(torso, C.osric, { at: [OX, 0.645, 0] }, 0.07, 0.03, 10);

  // Head: weathered face, rust beard, knit cap.
  b.ball(head, C.skin, { at: [OX, 0.725, 0.01], size: 0.15 });
  b.ball(head, C.rust, { at: [OX, 0.685, 0.045], size: [0.13, 0.09, 0.09] });
  // A tall watch cap, folded at the brim and slumped to one side, with a bobble.
  // legible18: the cap in his bright emerald with a dark brim and a big bobble, a light round
  // head shape against Hesper's dark pointed hood.
  b.lathe(head, C.cloth, [0.085, 0.76, 0.083, 0.82, 0.065, 0.88, 0.034, 0.915, 0, 0.92], {
    at: [OX, 0, -0.01],
  });
  b.ring(head, C.clothDark, { at: [OX, 0.77, -0.01] }, 0.082, 0.024, 10);
  b.ball(head, C.whitewash, { at: [OX - 0.02, 0.935, -0.02], size: 0.08 }, 0);

  // Right arm: rolled sleeve, bare forearm with an anchor, the fan's handle.
  b.cyl(armR, C.cloth, { at: [OX + 0.215, 0.53, 0.01], size: [0.1, 0.12, 0.1], rot: [0, 0, 0.25] });
  b.ring(armR, C.canvas, { at: [OX + 0.235, 0.47, 0.015], rot: [0, 0, 0.25] }, 0.05, 0.016, 8);
  b.cyl(armR, C.skin, {
    at: [OX + 0.255, 0.405, 0.03],
    size: [0.08, 0.13, 0.08],
    rot: [-0.2, 0, 0.2],
  });
  b.box(armR, C.tide, {
    at: [OX + 0.295, 0.41, 0.035],
    size: [0.01, 0.05, 0.032],
    rot: [0, 0, 0.2],
  });
  b.ball(armR, C.skin, { at: [OX + 0.28, 0.35, 0.05], size: 0.075 });
  b.tube(
    armR,
    C.brass,
    [OX + 0.28, 0.35, 0.05, FAN[0] - 0.04, FAN[1] - 0.12, FAN[2], FAN[0], FAN[1], FAN[2]],
    0.016,
    { at: [0, 0, 0] },
  );

  // The fan: a brass ring with six sailcloth panels, spinning about its hub.
  b.ring(fan, C.brass, { at: FAN, rot: [HALF_PI, 0, 0] }, FAN_R, 0.02, 20);
  b.ball(fan, C.brass, { at: FAN, size: 0.07 }, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = FAN[0] + Math.sin(a) * 0.105;
    const cy = FAN[1] + Math.cos(a) * 0.105;
    b.box(fan, C.sail, {
      at: [cx, cy, FAN[2] + 0.004],
      size: [0.085, 0.17, 0.012],
      rot: [0, 0, -a],
    });
    b.cyl(
      fan,
      C.brass,
      { at: [cx, cy, FAN[2] + 0.014], size: [0.012, 0.2, 0.012], rot: [0, 0, -a] },
      0.5,
      0.5,
      4,
    );
  }
  // The blur disc, shown only while he casts.
  b.cyl(
    blur,
    C.osric,
    { at: FAN, size: [FAN_R * 2, 0.016, FAN_R * 2], rot: [HALF_PI, 0, 0] },
    0.5,
    0.5,
    18,
  );

  // Left arm: fist on his hip.
  b.cyl(armL, C.cloth, { at: [OX - 0.225, 0.52, 0], size: [0.1, 0.13, 0.1], rot: [0, 0, -0.35] });
  b.cyl(armL, C.skin, {
    at: [OX - 0.25, 0.41, 0.04],
    size: [0.075, 0.13, 0.075],
    rot: [0.6, 0, 0.5],
  });
  b.ball(armL, C.skin, { at: [OX - 0.19, 0.35, 0.07], size: 0.07 });

  // The scarf's tail, in two pieces so it can stream.
  b.tube(
    scarf,
    C.osric,
    [OX - 0.06, 0.64, -0.08, OX - 0.11, 0.61, -0.19, OX - 0.17, 0.6, -0.3],
    0.03,
    { at: [0, 0, 0], size: 1 },
  );
  b.tube(scarfTail, C.osric, [OX - 0.17, 0.6, -0.3, OX - 0.21, 0.58, -0.43], 0.026, {
    at: [0, 0, 0],
  });
  return b.build();
}

export function animateOsric(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const s = Math.sin(a.stride);
  const breathe = Math.sin(t * 1.4);
  squash(p, O.torso, 1 + 0.015 * breathe * (1 - g), 1 + 0.01 * breathe * (1 - g), 1);
  nudge(p, O.head, 0, 0, 0, 0.03 * Math.sin(t * 0.8), 0.1 * Math.sin(t * 0.37), 0);
  // The fan idles round slowly in the draught.
  nudge(p, O.fan, 0, 0, 0, 0, 0, t * 0.6);
  // Walk: a rolling sailor's gait.
  nudge(p, O.root, 0, 0.02 * Math.abs(Math.cos(a.stride)) * g, 0, 0.05 * g, 0, 0.07 * s * g);
  nudge(p, O.legL, 0, 0, 0, 0.5 * s * g, 0, 0);
  nudge(p, O.legR, 0, 0, 0, -0.5 * s * g, 0, 0);
  nudge(p, O.armR, 0, 0, 0, 0.15 * s * g, 0, 0);
  // Scarf: streams back and ripples, more when he moves or casts.
  const w = windup(a.act);
  const r = release(a.act);
  const wind = 0.35 + 0.5 * g + 0.6 * r;
  nudge(p, O.scarf, 0, 0, 0, -0.2 * wind + 0.12 * Math.sin(t * 3.1), 0.25 * Math.sin(t * 2.3), 0);
  nudge(
    p,
    O.scarfTail,
    0,
    0,
    0,
    -0.3 * wind + 0.25 * Math.sin(t * 4.3 + 1),
    0.35 * Math.sin(t * 3.4),
    0,
  );
  // Gust: draw the fan back, then sweep it forward as it blurs to a disc.
  nudge(
    p,
    O.armR,
    0,
    0.04 * w,
    -0.06 * w + 0.06 * r,
    0.45 * w - 0.75 * r,
    0.35 * w - 0.5 * r,
    0.15 * r,
  );
  nudge(p, O.torso, 0, 0, 0, -0.08 * w + 0.16 * r, 0.25 * w - 0.35 * r, 0);
  nudge(p, O.fan, 0, 0, 0, 0, 0, -Math.max(a.act, 0) * 40);
  const disc = r > 0.05 ? 1 : 0;
  squash(p, O.blur, disc, disc, disc);
  nudge(p, O.legR, 0, 0, 0, 0.25 * r, 0, 0);
  nudge(p, O.legL, 0, 0, 0, -0.2 * r, 0, 0);
  // Hit.
  const h = jolt(a.hit);
  nudge(p, O.torso, 0, 0, 0, -0.3 * h, 0, 0.12 * h);
  nudge(p, O.head, 0, 0, 0, -0.25 * h, 0, 0);
}

// ── Hesper ───────────────────────────────────────────────────────────────────────────────────

const H = { root: 0, torso: 1, hem: 2, head: 3, armR: 4, armL: 5, lantern: 6 } as const;
/** Where the lantern hangs from the crook's hook. */
const HOOK = [0.12, 1.2, 0.06] as const;

export function buildHesper(): ModelDef {
  const b = new ModelBuilder();
  const root = b.joint('root', -1, 0, 0, 0);
  identityBase(b, root, C.idHesper);
  const torso = b.joint('torso', root, 0, 0.1, 0);
  const hem = b.joint('hem', torso, 0, 0.14, 0);
  const head = b.joint('head', torso, 0, 0.64, 0);
  const armR = b.joint('armR', torso, 0.15, 0.58, 0);
  const armL = b.joint('armL', torso, -0.15, 0.58, 0);
  const lantern = b.joint('lantern', armR, HOOK[0], HOOK[1], HOOK[2]);

  // Layered slate-blue cloak and fur collar.
  b.lathe(
    torso,
    C.cloak,
    [0.2, 0.08, 0.19, 0.2, 0.155, 0.42, 0.12, 0.58, 0.085, 0.65],
    {
      at: [0, 0, 0],
    },
    12,
  );
  b.lathe(
    torso,
    C.cloakDark,
    [0.185, 0.34, 0.165, 0.46, 0.13, 0.58, 0.085, 0.655],
    {
      at: [0, 0, -0.008],
    },
    12,
  );
  b.box(torso, C.clothDark, {
    at: [0, 0.27, 0.168],
    size: [0.045, 0.36, 0.02],
    rot: [-0.13, 0, 0],
  });
  b.ring(torso, C.fur, { at: [0, 0.635, 0] }, 0.1, 0.048, 12);

  // The icicle hem.
  b.ring(hem, C.cloakDark, { at: [0, 0.09, 0] }, 0.196, 0.018, 14);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const len = 0.045 + 0.03 * ((i * 7) % 3);
    b.cyl(
      hem,
      C.ice,
      { at: [Math.sin(a) * 0.2, 0.08 - len / 2, Math.cos(a) * 0.2], size: [0.035, len, 0.035] },
      0.5,
      0,
      5,
    );
  }

  // Curled hood, shadowed face, veil and glowing eyes.
  b.lathe(
    head,
    C.cloak,
    [0.11, 0.62, 0.13, 0.72, 0.12, 0.84, 0.08, 0.93, 0.03, 0.98, 0, 0.99],
    {
      at: [0, 0, -0.02],
    },
    12,
  );
  b.ball(head, C.outline, { at: [0, 0.77, 0.075], size: [0.13, 0.15, 0.08] });
  b.box(head, C.cloth, { at: [0, 0.725, 0.112], size: [0.115, 0.06, 0.014] });
  for (const x of [-0.028, 0.028]) {
    b.ball(head, C.rime, { at: [x, 0.785, 0.108], size: 0.026, glow: 'rime', power: 0.8 }, 0);
  }
  b.tube(
    head,
    C.cloak,
    [0, 0.96, -0.03, 0, 1.03, -0.06, 0, 1.06, -0.12, 0, 1.03, -0.17, 0, 0.98, -0.15],
    0.03,
    { at: [0, 0, 0] },
  );

  // Right arm and the crook.
  b.cyl(
    armR,
    C.cloak,
    { at: [0.175, 0.5, 0.03], size: [0.09, 0.2, 0.09], rot: [-0.1, 0, 0.15] },
    0.45,
    0.6,
  );
  b.ball(armR, C.skin, { at: [0.2, 0.41, 0.055], size: 0.055 });
  b.cyl(armR, C.wood, { at: [0.21, 0.63, 0.06], size: [0.03, 1.12, 0.03] }, 0.5, 0.5, 6);
  b.tube(
    armR,
    C.wood,
    [
      0.21,
      1.17,
      0.06,
      0.21,
      1.26,
      0.06,
      0.18,
      1.31,
      0.06,
      0.135,
      1.29,
      0.06,
      HOOK[0],
      HOOK[1] + 0.03,
      HOOK[2],
    ],
    0.017,
    { at: [0, 0, 0] },
  );

  // The fen lantern on its hook: a brass cage round a cold flame.
  const ly = HOOK[1] - 0.1;
  b.cyl(
    lantern,
    C.brass,
    { at: [HOOK[0], HOOK[1] - 0.02, HOOK[2]], size: [0.01, 0.05, 0.01] },
    0.5,
    0.5,
    4,
  );
  b.cyl(
    lantern,
    C.brass,
    { at: [HOOK[0], ly + 0.055, HOOK[2]], size: [0.08, 0.03, 0.08] },
    0.1,
    0.5,
    6,
  );
  b.cyl(
    lantern,
    C.brass,
    { at: [HOOK[0], ly - 0.055, HOOK[2]], size: [0.08, 0.02, 0.08] },
    0.5,
    0.5,
    6,
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.cyl(
      lantern,
      C.brass,
      {
        at: [HOOK[0] + Math.sin(a) * 0.035, ly, HOOK[2] + Math.cos(a) * 0.035],
        size: [0.01, 0.1, 0.01],
      },
      0.5,
      0.5,
      4,
    );
  }
  b.ball(lantern, C.rime, {
    at: [HOOK[0], ly, HOOK[2]],
    size: [0.055, 0.075, 0.055],
    glow: 'rime',
    power: 0.85,
  });

  b.cyl(
    armL,
    C.cloak,
    { at: [-0.17, 0.5, 0.04], size: [0.09, 0.2, 0.09], rot: [-0.35, 0, -0.1] },
    0.45,
    0.6,
  );
  b.ball(armL, C.skin, { at: [-0.17, 0.42, 0.1], size: 0.055 });
  return b.build();
}

export function animateHesper(a: AnimIn, out: AnimOut): void {
  const p = out.pose;
  resetPose(p);
  const t = a.t + a.phase;
  const g = a.gait;
  const s = Math.sin(a.stride);
  const breathe = Math.sin(t * 1.2);
  squash(p, H.torso, 1, 1 + 0.01 * breathe * (1 - g), 1);
  nudge(p, H.head, 0, 0, 0, 0.03 * Math.sin(t * 0.7), 0.1 * Math.sin(t * 0.31), 0);
  // The lantern swings on its hook.
  const swing = 0.1 * Math.sin(t * 1.9) + 0.25 * g * Math.sin(a.stride * 0.5);
  nudge(p, H.lantern, 0, 0, 0, 0.06 * Math.sin(t * 1.3), 0, swing);
  // She glides: no stride, the hem sways and the cloak leans in.
  nudge(p, H.root, 0, 0.012 * Math.abs(Math.cos(a.stride)) * g, 0, 0.1 * g, 0, 0);
  nudge(p, H.hem, 0, 0, 0, -0.08 * g, 0, 0.06 * s * g + 0.02 * Math.sin(t * 1.1));
  nudge(p, H.armR, 0, 0, 0, 0.12 * s * g, 0, 0);
  // Rime: lift the crook and thrust the lantern toward the target.
  const w = windup(a.act);
  const r = release(a.act);
  nudge(p, H.armR, 0, 0.03 * w, 0.02 * r, -0.25 * w - 0.75 * r, 0, -0.1 * w);
  nudge(p, H.lantern, 0, 0, 0, 0.25 * w + 0.7 * r, 0, 0);
  nudge(p, H.torso, 0, 0, 0, -0.06 * w + 0.12 * r, 0, 0);
  nudge(p, H.armL, 0, 0, 0, -0.4 * w - 0.2 * r, 0, -0.3 * w);
  nudge(p, H.hem, 0, 0, 0, 0.05 * r, 0, 0);
  // Hit.
  const h = jolt(a.hit);
  nudge(p, H.torso, 0, 0, 0, -0.28 * h, 0, 0);
  nudge(p, H.head, 0, 0, 0, -0.25 * h, 0, 0);
  nudge(p, H.lantern, 0, 0, 0, 0, 0, 0.5 * h);
  // Cold light, brighter as she casts (held under the bloom threshold).
  out.glow[3] = 1 + 0.06 * Math.sin(t * 2.3) + 0.25 * w + 0.35 * r;
}
