import { describe, expect, it } from 'vitest';
import { AFFINE_FLOATS, affine, apply, mul, pivotTrs, trs } from './affine';
import { ANCHOR_CHAIN_POINTS } from './bosses';
import {
  BIG_KINDS,
  BOSS_HALF,
  BOSS_KINDS,
  buildKinds,
  MODEL_KINDS,
  REGION_BOSS_KINDS,
} from './kinds';
import { type AnimIn, POSE_FLOATS, release, windup } from './pose';

const kinds = buildKinds();
const WRIGHTS = ['wren', 'osric', 'hesper'] as const;
/** Every Drowned model, bosses included: every kind that is not a wright (enemies21: derived). */
const DROWNED = MODEL_KINDS.filter((k) => !(WRIGHTS as readonly string[]).includes(k));
/** The rank and file: every Drowned that is not a boss. */
const MINIONS = DROWNED.filter((d) => !BOSS_KINDS.includes(d));
const height = (k: (typeof MODEL_KINDS)[number]) => kinds[k].extent.maxY;
const width = (k: (typeof MODEL_KINDS)[number]) => {
  const e = kinds[k].extent;
  return Math.max(e.maxX - e.minX, e.maxZ - e.minZ);
};

describe('unit silhouettes', () => {
  it('report', () => {
    for (const k of MODEL_KINDS) {
      const e = kinds[k].extent;
      console.log(
        k.padEnd(11),
        `y ${e.minY.toFixed(2)} h ${e.maxY.toFixed(2)} w ${(e.maxX - e.minX).toFixed(2)} d ${(e.maxZ - e.minZ).toFixed(2)}`,
        `x ${e.minX.toFixed(2)}..${e.maxX.toFixed(2)} z ${e.minZ.toFixed(2)}..${e.maxZ.toFixed(2)} r ${e.radius.toFixed(2)} tris ${e.triangles} groups ${kinds[k].def.groups.length}`,
      );
    }
  });

  it('wrights stand tall, well over any Drowned but a boss, and over the bosses too', () => {
    // Boss exception (boss5, critic4 #17): a boss may come close to a wright's height so it
    // reads as a boss on a phone, but no Drowned, boss or not, stands taller than a wright.
    const tallestMinion = Math.max(...MINIONS.map(height));
    const tallestBoss = Math.max(...BOSS_KINDS.map(height));
    for (const w of WRIGHTS) {
      expect(height(w)).toBeGreaterThan(0.85);
      expect(height(w)).toBeGreaterThan(tallestMinion + 0.2);
      expect(height(w)).toBeGreaterThan(tallestBoss + 0.05);
    }
  });

  it('Hesper is the tallest and Osric the widest wright', () => {
    expect(height('hesper')).toBeGreaterThan(height('wren'));
    expect(height('hesper')).toBeGreaterThan(height('osric'));
    const wide = (k: 'wren' | 'osric' | 'hesper') => kinds[k].extent.maxX - kinds[k].extent.minX;
    expect(wide('osric')).toBeGreaterThan(wide('wren') + 0.1);
    expect(wide('osric')).toBeGreaterThan(wide('hesper') + 0.1);
  });

  it('the Drowned are low and wide', () => {
    for (const d of DROWNED) expect(height(d) / width(d)).toBeLessThan(1);
  });

  it('every unit fits its footprint', () => {
    for (const k of MODEL_KINDS) {
      const e = kinds[k].extent;
      // Boss exception (boss5): a size-1 boss may overhang to BOSS_HALF, still clear of a
      // neighbour's model (which keeps 0.45 back from the shared tile line).
      const half = BIG_KINDS.includes(k) ? 1 : BOSS_KINDS.includes(k) ? BOSS_HALF : 0.55;
      for (const v of [e.minX, e.maxX, e.minZ, e.maxZ])
        expect(Math.abs(v)).toBeLessThanOrEqual(half);
      // The Choir singer's frosted pool sits a hair into the ground at its boss scale.
      expect(e.minY).toBeGreaterThanOrEqual(BOSS_KINDS.includes(k) ? -0.05 : -0.04);
    }
  });

  it('bosses fill their 2 × 2 footprint and stand taller than any small Drowned', () => {
    const small = MINIONS.filter((d) => !BIG_KINDS.includes(d));
    for (const k of BIG_KINDS) {
      expect(width(k)).toBeGreaterThan(1.8);
      expect(height(k)).toBeGreaterThan(Math.max(...small.map(height)));
    }
  });

  it('keeps triangle counts phone-sized', () => {
    for (const k of MODEL_KINDS) expect(kinds[k].extent.triangles).toBeLessThan(3000);
  });

  it('joint trees are well formed and every joint is used or a parent', () => {
    for (const k of MODEL_KINDS) {
      const { joints, groups } = kinds[k].def;
      expect(joints[0]!.parent).toBe(-1);
      joints.forEach((j, i) => {
        if (i > 0) expect(j.parent).toBeGreaterThanOrEqual(0);
        expect(j.parent).toBeLessThan(i);
      });
      for (const g of groups) expect(g.joint).toBeLessThan(joints.length);
      expect(groups.length).toBeLessThanOrEqual(12);
    }
  });

  it('glow parts: the Drowned glow eye only; wrights charge or rime', () => {
    for (const d of DROWNED) {
      for (const g of kinds[d].def.groups) expect(['none', 'eye']).toContain(g.glow);
      expect(kinds[d].def.groups.some((g) => g.glow === 'eye')).toBe(true);
    }
    expect(kinds.wren.def.groups.some((g) => g.glow === 'charge')).toBe(true);
    expect(kinds.hesper.def.groups.some((g) => g.glow === 'rime')).toBe(true);
    for (const g of kinds.osric.def.groups) expect(g.glow).toBe('none');
  });

  it('animators write finite poses through a whole act, hit and walk', () => {
    for (const k of MODEL_KINDS) {
      const n = kinds[k].def.joints.length;
      const out = { pose: new Float32Array(n * POSE_FLOATS), glow: new Float32Array(4) };
      for (let i = 0; i <= 20; i++) {
        const s = i / 20;
        out.glow.fill(1);
        kinds[k].animate(
          {
            t: s * 3,
            phase: 1,
            gait: s,
            stride: s * 9,
            act: s,
            hit: s,
            charge: s * 2,
            mired: s,
            wounded: s,
            world: s * 5,
            motion: 1,
          },
          out,
        );
        for (const v of out.pose) expect(Number.isFinite(v)).toBe(true);
        for (const v of out.glow) expect(Number.isFinite(v)).toBe(true);
      }
    }
  });
});

describe('region bosses', () => {
  const rest = (over: Partial<AnimIn> = {}): AnimIn => ({
    t: 2,
    phase: 0,
    gait: 0,
    stride: 0,
    act: -1,
    hit: -1,
    charge: 0,
    mired: 0,
    wounded: 0,
    world: 3,
    motion: 1,
    ...over,
  });
  const run = (k: (typeof REGION_BOSS_KINDS)[number], a: AnimIn) => {
    const n = kinds[k].def.joints.length;
    const out = { pose: new Float32Array(n * POSE_FLOATS), glow: new Float32Array(4).fill(1) };
    kinds[k].animate(a, out);
    return out;
  };

  it('the size-1 bosses out-size every small Drowned; the Dredger stands tallest of all', () => {
    const others = MINIONS.filter((d) => !BIG_KINDS.includes(d));
    for (const k of ['dredger', 'singer'] as const) {
      expect(height(k)).toBeGreaterThan(Math.max(...others.map(height)) + 0.1);
      expect(width(k)).toBeGreaterThan(Math.max(...others.map(width)));
    }
    for (const d of DROWNED.filter((d) => d !== 'dredger')) {
      expect(height('dredger')).toBeGreaterThan(height(d));
    }
  });

  it('the Choir singer stands taller than the Tidecaller it grew from', () => {
    expect(height('singer')).toBeGreaterThan(height('tidecaller') + 0.05);
  });

  it('wounded: each leans, dims its signal and opens its crack', () => {
    for (const k of REGION_BOSS_KINDS) {
      const whole = run(k, rest());
      const hurt = run(k, rest({ wounded: 1 }));
      expect(hurt.glow[2]!).toBeLessThan(whole.glow[2]! * 0.8);
      const c = kinds[k].def.joints.findIndex((j) => j.name === 'crack');
      expect(c).toBeGreaterThan(0);
      expect(whole.pose[c * POSE_FLOATS + 6]!).toBeLessThan(0.5);
      expect(hurt.pose[c * POSE_FLOATS + 6]!).toBeCloseTo(1);
    }
  });

  it('the Choir sways in step, and holds still under reduced motion', () => {
    const body = kinds.singer.def.joints.findIndex((j) => j.name === 'body');
    const roll = (a: AnimIn) => run('singer', a).pose[body * POSE_FLOATS + 5]!;
    expect(roll(rest({ phase: 0 }))).toBeCloseTo(roll(rest({ phase: 17 })));
    expect(Math.abs(roll(rest({ world: 1.7 })))).toBeGreaterThan(0.03);
    expect(roll(rest({ world: 1.7, motion: 0 }))).toBeCloseTo(0);
  });

  it('the Anchor exports two chain points, fore and aft, on its anchors, inside its footprint', () => {
    const [fore, aft] = kinds.anchor.chains;
    expect(kinds.anchor.chains).toHaveLength(2);
    expect(kinds.anchor.def.joints[fore!.joint]!.name).toBe('anchor');
    expect(kinds.anchor.def.joints[aft!.joint]!.name).toBe('anchorAft');
    expect(fore!.at).toEqual(ANCHOR_CHAIN_POINTS.fore);
    expect(aft!.at).toEqual(ANCHOR_CHAIN_POINTS.aft);
    // On opposite sides along its line: the bow ahead (+z), the stern behind.
    expect(fore!.at[2]).toBeGreaterThan(0.4);
    expect(aft!.at[2]).toBeLessThan(-0.4);
    for (const c of [fore!, aft!]) {
      for (const v of [c.at[0], c.at[2]]) expect(Math.abs(v * kinds.anchor.scale)).toBeLessThan(1);
      expect(c.at[1] * kinds.anchor.scale).toBeLessThan(height('anchor'));
    }
    expect(kinds.dredger.chains).toHaveLength(0);
  });
});

describe('affine', () => {
  it('composes like matrices', () => {
    const a = trs(affine(), 1, 2, 3, 0, Math.PI / 2, 0);
    const b = trs(affine(), 1, 0, 0);
    const out = new Float32Array(AFFINE_FLOATS);
    mul(out, a, b);
    const p = [0, 0, 0];
    apply(out, 0, 0, 0, p);
    // b moves +1 x, a turns +x to −z (yaw +90° takes +z to +x) and moves (1,2,3).
    expect(p[0]).toBeCloseTo(1);
    expect(p[1]).toBeCloseTo(2);
    expect(p[2]).toBeCloseTo(2);
  });

  it('rotates about a pivot, leaving the pivot fixed', () => {
    const m = pivotTrs(affine(), 0.2, 0.6, 0, 0, 0, 0, 0.7, 0.3, 1.1, 1, 1, 1);
    const p = [0, 0, 0];
    apply(m, 0.2, 0.6, 0, p);
    expect(p[0]).toBeCloseTo(0.2);
    expect(p[1]).toBeCloseTo(0.6);
    expect(p[2]).toBeCloseTo(0);
  });

  it('a positive pitch leans +y toward +z', () => {
    const m = trs(affine(), 0, 0, 0, 0.5, 0, 0);
    const p = [0, 0, 0];
    apply(m, 0, 1, 0, p);
    expect(p[2]).toBeGreaterThan(0.4);
  });
});

describe('act curves', () => {
  it('wind up, then release, then rest', () => {
    expect(windup(-1)).toBe(0);
    expect(windup(0.35)).toBeCloseTo(1);
    expect(windup(0.6)).toBe(0);
    expect(release(0.55)).toBeCloseTo(1);
    expect(release(1)).toBeCloseTo(0);
  });
});
