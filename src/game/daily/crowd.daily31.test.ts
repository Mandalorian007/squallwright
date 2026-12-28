// daily31 (panel23g-b #2: "sprites still stack on the dailies after Hint's moves"): a property
// over every map the daily squall can fall on. For the positions Hint plays through and for
// seeded tight clusters, once the neighbours have stepped apart (render/nudge.ts):
//  - no unit's body box covers more than a set share of another unit's body;
//  - two units a column apart in one screen row are never pushed together;
//  - no unit's HP plate covers more than a set share of another unit's body, and stepping it
//    aside never makes that worse (render/health.ts).
// The boxes are the render's own stand-ins seen by its fixed camera (yaw 45°), at the upright
// phone's pitch and at the lowest landscape one.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { PLATE_COVER, plateCover, plateSize, plateStep } from '../../render/health';
import { newUnitView, type UnitView } from '../../render/model';
import { crowdScale, NUDGE, nudgeX, nudgeZ, ROW_GIVE, stepNudges } from '../../render/nudge';
import { createRules } from '../../rules';
import { createRng, nextFloat } from '../../rules/rng';
import type { BattleState, GameState } from '../../rules/types';
import { type HintPlan, hintPlan } from '../controller/assist';
import { addDays } from './date';
import { dailyMapId, dailyMapPool, dailySetup } from './setup';

const content = loadContent();
const rules = createRules(content);

/** The camera's pitch: an upright phone, and the lowest landscape one. */
const PORTRAIT = (62 * Math.PI) / 180;
const LANDSCAPE = (30 * Math.PI) / 180;
/**
 * The most of another unit's body one body may cover. In play (measured 0.12 upright, 0.45 at
 * the low camera, where one straight in front covered 0.56 before), and in a cluster of eight in
 * a 5 × 5 patch, tighter than play gets (0.20 upright).
 */
const BODY_PORTRAIT = 0.16;
const BODY_LANDSCAPE = 0.5;
const BODY_CLUSTER = 0.24;
/**
 * The most of another unit's body a placed plate may cover, upright (measured 0.41: a beetle
 * with a hero behind each shoulder has no free side). Unplaced it reached 0.6.
 */
const PLATE_MAX = 0.45;
/** Placed plates cover at most this share of what they covered unplaced, summed (0.33, 0.5). */
const PLATE_PLAY = 0.45;
const PLATE_CLUSTER = 0.6;
/** Slack on the row rule: the solver eases to it. */
const ROW_SLACK = 0.005;
/** CSS px to a tile's side on a 390 px phone. */
const PX = 30;
/** The render's stand-in boxes (render/index.ts): half-width and height, in tiles. */
const BOX = { wright: { r: 0.3, h: 1.15 }, drowned: { r: 0.42, h: 0.6 } } as const;

interface Seen {
  x0: number;
  x1: number;
  /** Screen y of the head's top and of the feet's near edge (down the screen is +). */
  top: number;
  feet: number;
  far: number;
  depth: number;
}

function see(u: UnitView, pitch: number): Seen {
  const k = crowdScale(u);
  const box = BOX[u.side === 'wright' ? 'wright' : 'drowned'];
  const cx = u.x + nudgeX(u.nudge);
  const cz = u.y + nudgeZ(u.nudge);
  const across = (cx - cz) * Math.SQRT1_2;
  const depth = (cx + cz) * Math.SQRT1_2;
  const w = box.r * k * Math.SQRT2;
  const s = Math.sin(pitch);
  const c = Math.cos(pitch);
  return {
    x0: across - w,
    x1: across + w,
    top: depth * s - box.h * k * c,
    far: (depth - w) * s - box.h * k * c,
    feet: (depth + w) * s,
    depth,
  };
}

/** The share of `t`'s body box that `o`'s covers. */
function cover(o: Seen, t: Seen): number {
  const w = Math.min(o.x1, t.x1) - Math.max(o.x0, t.x0);
  const h = Math.min(o.feet, t.feet) - Math.max(o.far, t.far);
  return w <= 0 || h <= 0 ? 0 : (w * h) / ((t.x1 - t.x0) * (t.feet - t.far));
}

function views(b: BattleState, nudged = true): UnitView[] {
  const us: UnitView[] = [];
  for (const u of b.units) {
    if (u.hp <= 0) continue;
    const v = newUnitView(u.id);
    v.x = u.x;
    v.y = u.y;
    v.side = u.side;
    v.size = u.size ?? 1;
    us.push(v);
  }
  const solid = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= b.width || y >= b.height) return false;
    const k = b.tiles[y * b.width + x]?.kind;
    return k === 'house' || k === 'rock' || k === 'mountain';
  };
  if (nudged) for (let i = 0; i < 80; i++) stepNudges(us, 1 / 20, solid);
  return us;
}

interface Worst {
  body: number;
  bodyLow: number;
  row: number;
  plate: number;
  /** Summed over `plates` plates: the worst-covered body's share, placed and unplaced. */
  plateSum: number;
  plateWas: number;
  plates: number;
  /** Plates a step made worse, or took off their own head. */
  bad: number;
  eg: string;
}

/** Fold one position into the worst seen so far. */
function measure(b: BattleState, tag: string, worst: Worst, nudged = true): void {
  const us = views(b, nudged).filter((u) => u.size === 1);
  for (const pitch of [PORTRAIT, LANDSCAPE]) {
    const rs = us.map((u) => see(u, pitch));
    for (let i = 0; i < us.length; i++) {
      for (let j = 0; j < us.length; j++) {
        if (i === j || rs[i]!.depth <= rs[j]!.depth) continue;
        const c = cover(rs[i]!, rs[j]!);
        if (pitch === PORTRAIT && c > worst.body) {
          worst.body = c;
          worst.eg = `${tag}: ${us[i]!.id} over ${us[j]!.id}`;
        }
        if (pitch === LANDSCAPE && c > worst.bodyLow) worst.bodyLow = c;
      }
    }
  }
  // One screen row, a column apart.
  for (let i = 0; i < us.length; i++) {
    for (let j = 0; j < us.length; j++) {
      const a = us[i]!;
      const c = us[j]!;
      if (c.x - a.x !== 1 || c.y - a.y !== -1) continue;
      worst.row = Math.max(worst.row, a.nudge - c.nudge);
    }
  }
  // Plates, upright: each over its own head, stepped off the bodies behind it.
  const rs = us.map((u) => see(u, PORTRAIT));
  const bodies: number[] = [];
  for (const o of rs) bodies.push(o.x0 * PX, o.top * PX, (o.x1 - o.x0) * PX, (o.feet - o.top) * PX);
  for (let i = 0; i < us.length; i++) {
    const [w, h] = plateSize(3);
    const ax = ((rs[i]!.x0 + rs[i]!.x1) / 2) * PX;
    const ay = rs[i]!.top * PX - 6;
    const step = plateStep(ax, ay, w, h, bodies, i);
    let at = 0;
    let put = 0;
    for (let j = 0; j < us.length; j++) {
      if (i === j) continue;
      const o = rs[j]!;
      const box = [o.x0 * PX, o.x1 * PX, o.top * PX, o.feet * PX] as const;
      at = Math.max(at, plateCover(ax, ay, w, h, ...box));
      put = Math.max(put, plateCover(ax + step, ay, w, h, ...box));
    }
    worst.plate = Math.max(worst.plate, put);
    worst.plateSum += put;
    worst.plateWas += at;
    worst.plates++;
    // A step never makes it worse, and never leaves the plate's own head.
    if (put > at + 1e-9 || Math.abs(step) > w / 2 + 1e-9) worst.bad++;
  }
}

const fresh = (): Worst => ({
  body: 0,
  bodyLow: 0,
  row: -1,
  plate: 0,
  plateSum: 0,
  plateWas: 0,
  plates: 0,
  bad: 0,
  eg: '',
});

/** One date for each map of the pool: the first day it falls on from 12-21. */
function datesByMap(): Map<string, string> {
  const pool = dailyMapPool(content);
  const out = new Map<string, string>();
  for (let d = 0; d < 400 && out.size < pool.length; d++) {
    const date = addDays('2026-12-21', d);
    const id = dailyMapId(content, date);
    if (!out.has(id)) out.set(id, date);
  }
  return out;
}

describe('daily31: no unit stands on another, on any daily map', () => {
  const dates = datesByMap();

  it('covers every map the squall can fall on', () => {
    expect(dates.size).toBe(dailyMapPool(content).length);
    expect(dates.size).toBeGreaterThan(10);
  });

  it('the positions Hint plays through', () => {
    const real = performance.now;
    performance.now = () => 0;
    const worst = fresh();
    let seen = 0;
    try {
      for (const [map, date] of dates) {
        let s: GameState = rules.autoDeploy({
          version: 1,
          run: null,
          battle: rules.newBattle(dailySetup(content, date).battle),
        });
        for (let guard = 0; guard < 60; guard++) {
          const phase = s.battle?.phase;
          if (!phase || phase === 'won' || phase === 'lost') break;
          if (phase === 'player') {
            measure(s.battle!, `${map} T${s.battle!.turn}`, worst);
            seen++;
            let prev: HintPlan | null = null;
            for (let n = 0; n < 10 && s.battle?.phase === 'player'; n++) {
              const plan = hintPlan(rules, s, prev);
              if (!plan || plan.kind !== 'step' || !plan.action) break;
              prev = plan;
              s = rules.applyAction(s, plan.action).state;
              if (s.battle) {
                measure(s.battle, `${map} T${s.battle.turn}+${n + 1}`, worst);
                seen++;
              }
            }
            if (s.battle?.phase !== 'player') continue;
          }
          const legal = rules.legalActions(s);
          const end = legal.find((a) => a.type === 'endTurn') ?? legal[0];
          if (!end) break;
          s = rules.applyAction(s, end).state;
        }
      }
    } finally {
      performance.now = real;
    }
    expect(seen).toBeGreaterThan(200);
    expect(worst.body, worst.eg).toBeLessThanOrEqual(BODY_PORTRAIT);
    expect(worst.bodyLow).toBeLessThanOrEqual(BODY_LANDSCAPE);
    expect(worst.row).toBeLessThanOrEqual(ROW_GIVE + ROW_SLACK);
    expect(worst.bad).toBe(0);
    expect(worst.plate).toBeLessThanOrEqual(PLATE_MAX);
    expect(worst.plateSum).toBeLessThanOrEqual(worst.plateWas * PLATE_PLAY);
  }, 120_000);

  it('seeded tight clusters on each map', () => {
    const worst = fresh();
    const bare = fresh();
    let seen = 0;
    for (const [map, date] of dates) {
      const base = rules.newBattle(dailySetup(content, date).battle);
      const rng = createRng(`daily31-crowd:${map}`);
      const open: { x: number; y: number }[] = [];
      for (let y = 0; y < base.height; y++) {
        for (let x = 0; x < base.width; x++) {
          const k = base.tiles[y * base.width + x]!.kind;
          if (k === 'ground' || k === 'water' || k === 'ice') open.push({ x, y });
        }
      }
      for (let n = 0; n < 24; n++) {
        const at = open[Math.floor(nextFloat(rng) * open.length)]!;
        const near = open
          .filter((c) => Math.abs(c.x - at.x) <= 2 && Math.abs(c.y - at.y) <= 2)
          .map((c) => ({ c, r: nextFloat(rng) }))
          .sort((a, b) => a.r - b.r)
          .slice(0, 8)
          .map((e) => e.c);
        const units = near.map((c, i) => ({
          ...base.units[0]!,
          id: `u${i}`,
          side: i < 3 ? ('wright' as const) : ('drowned' as const),
          size: 1,
          hp: 3,
          x: c.x,
          y: c.y,
        }));
        const b = { ...base, units } as BattleState;
        measure(b, `${map} #${n}`, worst);
        measure(b, `${map} #${n}`, bare, false);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(240);
    expect(worst.body, worst.eg).toBeLessThanOrEqual(BODY_CLUSTER);
    expect(worst.bodyLow).toBeLessThanOrEqual(BODY_LANDSCAPE);
    expect(worst.row).toBeLessThanOrEqual(ROW_GIVE + ROW_SLACK);
    expect(worst.bad).toBe(0);
    expect(worst.plate).toBeLessThanOrEqual(PLATE_MAX);
    expect(worst.plateSum).toBeLessThanOrEqual(worst.plateWas * PLATE_CLUSTER);
    // The same clusters with nobody stepping aside stack worse at the low camera.
    expect(bare.bodyLow).toBeGreaterThan(worst.bodyLow + 0.04);
    expect(NUDGE).toBeGreaterThan(ROW_GIVE);
    expect(PLATE_COVER).toBeLessThan(PLATE_MAX);
  });
});
