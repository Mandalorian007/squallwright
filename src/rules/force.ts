// Forced movement (R-6): push, pull, slide, bump, fall, mire, and the Maelstrom's mouth.

import { damage, houseHit, removeUnit } from './damage';
import { DX, DY } from './geom';
import { type Ctx, defOf, inBounds, isEater, tileAt, unitAt } from './state';
import { BUMP_DROWNED, BUMP_HERO } from './tuning';
import type { Cause, Dir, Unit } from './types';

/**
 * Casual (D-032) cuts two edge rules. They stay in the code, off, for a later hard mode:
 * - MIRE: a ground Drowned pushed into water stopped there and skipped its next move.
 * - FROZEN_SLIDES: a frozen unit slid like an ice block until it hit something.
 * Ice tiles still carry a pushed unit one tile further (the Rime Fens' own rule).
 */
const MIRE: boolean = false;
const FROZEN_SLIDES: boolean = false;

/** A unit is eaten by the Maelstrom: `eaten`, then death / down (R-11.8). */
export function eat(ctx: Ctx, u: Unit, by: Unit): void {
  ctx.ev.push({ type: 'eaten', unit: u.id, by: by.id, from: { x: u.x, y: u.y } });
  removeUnit(ctx, u);
}

/**
 * A bump's base damage to one side of it (R-6.2): a Drowned takes 2; a wright or a boss takes 1.
 * Collisions are Osric's kill engine; a wright pushed into a rock still only takes a knock.
 */
export const bumpDamage = (ctx: Ctx, u: Unit): number =>
  u.side === 'drowned' && !defOf(ctx.c, u).boss ? BUMP_DROWNED : BUMP_HERO;

/** Is the unit still on the board? */
const alive = (ctx: Ctx, u: Unit): boolean => ctx.s.units.includes(u);

/** `forcedMove(U, d, steps, cause)` exactly as R-6. */
export function forcedMove(ctx: Ctx, u: Unit, d: Dir, steps: number, cause: Cause): void {
  const s = ctx.s;
  const def = defOf(ctx.c, u);
  const here = () => ({ x: u.x, y: u.y });
  // 1. Resist. A frozen unit doesn't: it slides as an ice block (R-6.6).
  if (def.braced || def.boss) {
    const reason = def.braced ? 'braced' : 'boss';
    ctx.ev.push({ type: 'pushResisted', unit: u.id, at: here(), dir: d, reason });
    return;
  }
  let left = steps;
  let sliding = false;
  const block = FROZEN_SLIDES && u.frozen;
  // 2. Step until stopped.
  while (left > 0 && alive(ctx, u)) {
    const tx = u.x + DX[d];
    const ty = u.y + DY[d];
    // 2.1 Edge: stops with no damage.
    if (!inBounds(s, tx, ty)) {
      ctx.ev.push({ type: 'pushEdge', unit: u.id, at: here(), dir: d });
      return;
    }
    // 2.2 A unit: eaten by the eye, else a bump.
    const v = unitAt(s, tx, ty);
    if (v) {
      if (isEater(ctx.c, v)) {
        eat(ctx, u, v);
        return;
      }
      ctx.ev.push({
        type: 'bump',
        unit: u.id,
        at: here(),
        dir: d,
        into: { kind: 'unit', unit: v.id, at: { x: tx, y: ty } },
      });
      damage(ctx, u, bumpDamage(ctx, u), 'bump');
      if (alive(ctx, v)) damage(ctx, v, bumpDamage(ctx, v), 'bump');
      return;
    }
    const t = tileAt(s, tx, ty);
    // 2.3 Rock or mountain.
    if (t.kind === 'rock' || t.kind === 'mountain') {
      ctx.ev.push({
        type: 'bump',
        unit: u.id,
        at: here(),
        dir: d,
        into: { kind: 'tile', tile: t.kind, at: { x: tx, y: ty } },
      });
      damage(ctx, u, bumpDamage(ctx, u), 'bump');
      return;
    }
    // 2.4 House: the mover takes 1, then the house is hit.
    if (t.kind === 'house') {
      ctx.ev.push({
        type: 'bump',
        unit: u.id,
        at: here(),
        dir: d,
        into: { kind: 'tile', tile: 'house', at: { x: tx, y: ty } },
      });
      damage(ctx, u, bumpDamage(ctx, u), 'bump');
      houseHit(ctx, tx, ty, 'bump');
      return;
    }
    // 2.5 Enter.
    const from = here();
    u.x = tx;
    u.y = ty;
    ctx.ev.push({
      type: 'push',
      unit: u.id,
      from,
      to: { x: tx, y: ty },
      dir: d,
      cause: sliding ? 'slide' : cause,
    });
    // 2.6 Chasm.
    if (t.kind === 'chasm' && !def.flier) {
      ctx.ev.push({ type: 'fall', unit: u.id, at: { x: tx, y: ty } });
      removeUnit(ctx, u);
      return;
    }
    // 2.7 Water mires a ground Drowned and ends the move (not an ice block, which slides on).
    if (MIRE && t.kind === 'water' && u.side === 'drowned' && !def.flier && !def.boss && !block) {
      u.mired = true;
      ctx.ev.push({ type: 'mired', unit: u.id, at: { x: tx, y: ty } });
      return; // the water holds it: the move ends here
    }
    // 2.8 Ice, or a frozen unit anywhere: the next iteration is a slide and uses no step.
    if (block || (t.kind === 'ice' && !def.flier)) {
      sliding = true;
      continue;
    }
    // 2.9 A step is used.
    sliding = false;
    left--;
  }
}

/**
 * Gust's hurl (kit11, R-6.7): `u` flies in d, tile by tile with no step limit, until something
 * stops it, and every stop is a **slam**. The slam deals `impact` to a Drowned (a boss included)
 * and 1 to a wright, to the hurled unit and to the unit it hits:
 * - the board edge: the hurled unit slams into the storm wall (`pushEdge`, then its slam);
 * - a unit: `bump`, the hurled unit's slam, then the other unit's (an eye eats it instead);
 * - rock or mountain: `bump`, the hurled unit's slam;
 * - a house: `bump`, the hurled unit's slam, then the house is hit;
 * - a chasm: a non-flier falls (a kill).
 * A unit that can't be moved (braced, or a boss) takes the slam where it stands. Frozen Drowned
 * shatter (+2) as with any hit (R-5).
 */
export function hurl(ctx: Ctx, u: Unit, d: Dir, impact: number): void {
  const s = ctx.s;
  const def = defOf(ctx.c, u);
  const here = () => ({ x: u.x, y: u.y });
  const slam = (x: Unit) => (x.side === 'wright' ? 1 : impact);
  if (def.braced || def.boss) {
    const reason = def.braced ? 'braced' : 'boss';
    ctx.ev.push({ type: 'pushResisted', unit: u.id, at: here(), dir: d, reason });
    damage(ctx, u, slam(u), 'gust');
    return;
  }
  // The board is at most 8 wide: the guard only stops a malformed state from looping.
  for (let guard = 0; guard < 64 && alive(ctx, u); guard++) {
    const tx = u.x + DX[d];
    const ty = u.y + DY[d];
    if (!inBounds(s, tx, ty)) {
      ctx.ev.push({ type: 'pushEdge', unit: u.id, at: here(), dir: d });
      damage(ctx, u, slam(u), 'bump');
      return;
    }
    const v = unitAt(s, tx, ty);
    if (v) {
      if (isEater(ctx.c, v)) {
        eat(ctx, u, v);
        return;
      }
      ctx.ev.push({
        type: 'bump',
        unit: u.id,
        at: here(),
        dir: d,
        into: { kind: 'unit', unit: v.id, at: { x: tx, y: ty } },
      });
      damage(ctx, u, slam(u), 'bump');
      if (alive(ctx, v)) damage(ctx, v, slam(v), 'bump');
      return;
    }
    const t = tileAt(s, tx, ty);
    if (t.kind === 'rock' || t.kind === 'mountain' || t.kind === 'house') {
      ctx.ev.push({
        type: 'bump',
        unit: u.id,
        at: here(),
        dir: d,
        into: { kind: 'tile', tile: t.kind, at: { x: tx, y: ty } },
      });
      damage(ctx, u, slam(u), 'bump');
      if (t.kind === 'house') houseHit(ctx, tx, ty, 'bump');
      return;
    }
    const from = here();
    u.x = tx;
    u.y = ty;
    ctx.ev.push({ type: 'push', unit: u.id, from, to: { x: tx, y: ty }, dir: d, cause: 'gust' });
    if (t.kind === 'chasm' && !def.flier) {
      ctx.ev.push({ type: 'fall', unit: u.id, at: { x: tx, y: ty } });
      removeUnit(ctx, u);
      return;
    }
  }
}
