// The wrights' abilities (R-4.4) and upgrades (R-4.5): targets and resolution.

import { forcedMove } from './force';
import { DIRS, DX, DY, dirTo, leftOf, opposite, rightOf } from './geom';
import { strike } from './lightning';
import { type Ctx, canFreeze, defOf, hasUpgrade, inBounds, tileAt, unitAt } from './state';
import type { AbilityDef, AbilityId, Content, Coord, Dir, Unit } from './types';

/** A legal target of one ability use, with the direction it is aimed in. */
export interface Target {
  x: number;
  y: number;
  dir: Dir;
}

function abilityDef(c: Content, id: AbilityId): AbilityDef {
  const a = c.abilities[id];
  if (!a) throw new RangeError(`unknown ability ${id}`);
  return a;
}

/** Bolt: any tile 1–4 away in a line, not a house, rock or mountain (R-4.4). Reading order. */
function boltTargets(ctx: Ctx, w: Unit): Target[] {
  const s = ctx.s;
  const a = abilityDef(ctx.c, 'bolt');
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = a.minRange; k <= a.maxRange; k++) {
      const x = w.x + DX[d] * k;
      const y = w.y + DY[d] * k;
      if (!inBounds(s, x, y)) break;
      const kind = tileAt(s, x, y).kind;
      if (kind === 'house' || kind === 'rock' || kind === 'mountain') continue;
      out.push({ x, y, dir: d });
    }
  }
  return out.sort((p, q) => p.y - q.y || p.x - q.x);
}

/** Gust: the adjacent tile in each direction that is on the board. N, E, S, W. */
function gustTargets(ctx: Ctx, w: Unit): Target[] {
  const out: Target[] = [];
  for (const d of DIRS) {
    const x = w.x + DX[d];
    const y = w.y + DY[d];
    if (inBounds(ctx.s, x, y)) out.push({ x, y, dir: d });
  }
  return out;
}

/** Draft: the first unit 1–3 away in each direction, if it is 2–3 away (R-4.4). N, E, S, W. */
function draftTargets(ctx: Ctx, w: Unit): Target[] {
  const a = abilityDef(ctx.c, 'draft');
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = 1; k <= a.maxRange; k++) {
      const x = w.x + DX[d] * k;
      const y = w.y + DY[d] * k;
      if (!inBounds(ctx.s, x, y)) break;
      if (unitAt(ctx.s, x, y)) {
        if (k >= a.minRange) out.push({ x, y, dir: d });
        break;
      }
    }
  }
  return out;
}

/** Is (x, y) a legal Rime tile on its own: a non-frozen unit (not the Engine), or empty water? */
function rimeable(ctx: Ctx, x: number, y: number): boolean {
  if (!inBounds(ctx.s, x, y)) return false;
  const u = unitAt(ctx.s, x, y);
  if (u) return !u.frozen && canFreeze(ctx.c, u);
  return tileAt(ctx.s, x, y).kind === 'water';
}

/** Rime: an adjacent legal Rime tile. N, E, S, W. */
function rimeTargets(ctx: Ctx, w: Unit): Target[] {
  const out: Target[] = [];
  for (const d of DIRS) {
    const x = w.x + DX[d];
    const y = w.y + DY[d];
    if (rimeable(ctx, x, y)) out.push({ x, y, dir: d });
  }
  return out;
}

/** Every legal target of `ability` for wright `w`, in canonical order (R-13.4). */
export function targetsOf(ctx: Ctx, w: Unit, ability: AbilityId): Target[] {
  switch (ability) {
    case 'bolt':
      return boltTargets(ctx, w);
    case 'gust':
      return gustTargets(ctx, w);
    case 'draft':
      return draftTargets(ctx, w);
    case 'rime':
      return rimeTargets(ctx, w);
  }
}

/** The legal target at (x, y), or null. */
export function findTarget(
  ctx: Ctx,
  w: Unit,
  ability: AbilityId,
  x: number,
  y: number,
): Target | null {
  if (dirTo(w, { x, y }) === null) return null;
  for (const t of targetsOf(ctx, w, ability)) if (t.x === x && t.y === y) return t;
  return null;
}

/** Freeze a unit or ice a water tile at (x, y) (Rime). */
function rimeTile(ctx: Ctx, x: number, y: number): void {
  const u = unitAt(ctx.s, x, y);
  if (u) {
    u.frozen = true;
    // A frozen wright can neither move nor act for the rest of the turn (R-8.3).
    if (u.side === 'wright') u.acted = true;
    ctx.ev.push({ type: 'freeze', unit: u.id, at: { x: u.x, y: u.y }, cause: 'rime' });
    return;
  }
  tileAt(ctx.s, x, y).kind = 'ice';
  ctx.ev.push({ type: 'tile', at: { x, y }, from: 'water', to: 'ice', cause: 'rime' });
}

/** Collect the units on the given tiles (once each, in tile order), before anything moves. */
function unitsOn(ctx: Ctx, tiles: Coord[]): Unit[] {
  const out: Unit[] = [];
  for (const t of tiles) {
    if (!inBounds(ctx.s, t.x, t.y)) continue;
    const u = unitAt(ctx.s, t.x, t.y);
    if (u && !out.includes(u)) out.push(u);
  }
  return out;
}

/** Resolve one ability use (the target has been validated). */
export function resolveAbility(ctx: Ctx, w: Unit, ability: AbilityId, t: Target): void {
  const s = ctx.s;
  const d = t.dir;
  ctx.ev.push({
    type: 'cast',
    unit: w.id,
    ability,
    target: { x: t.x, y: t.y },
    dir: d,
  });
  switch (ability) {
    case 'bolt': {
      const a = abilityDef(ctx.c, 'bolt');
      strike(ctx, t.x, t.y, a.damage, 'bolt', { x: w.x, y: w.y });
      return;
    }
    case 'gust': {
      const a = abilityDef(ctx.c, 'gust');
      const steps = hasUpgrade(s, 'headwind') ? 2 : 1;
      // The line: farthest first (R-6.3). Terrain doesn't stop the wind.
      const line: Coord[] = [];
      for (let k = a.size; k >= 1; k--) line.push({ x: w.x + DX[d] * k, y: w.y + DY[d] * k });
      for (const u of unitsOn(ctx, line)) {
        if (s.units.includes(u)) forcedMove(ctx, u, d, steps, 'gust');
      }
      // Crosswind: the unit beside Osric on the left, then on the right, pushed outward.
      if (hasUpgrade(s, 'crosswind')) {
        for (const side of [leftOf(d), rightOf(d)]) {
          const x = w.x + DX[side];
          const y = w.y + DY[side];
          if (!inBounds(s, x, y) || !s.units.includes(w)) continue;
          const u = unitAt(s, x, y);
          if (u) forcedMove(ctx, u, side, steps, 'crosswind');
        }
      }
      return;
    }
    case 'draft': {
      const a = abilityDef(ctx.c, 'draft');
      const u = unitAt(s, t.x, t.y);
      if (u) forcedMove(ctx, u, opposite(d), a.size, 'draft');
      return;
    }
    case 'rime': {
      rimeTile(ctx, t.x, t.y);
      // Glacier: the next tile in line too, if it is a legal Rime tile on its own.
      if (hasUpgrade(s, 'glacier')) {
        const x = w.x + DX[d] * 2;
        const y = w.y + DY[d] * 2;
        if (rimeable(ctx, x, y)) rimeTile(ctx, x, y);
      }
      return;
    }
  }
}

/** Can this wright still act this turn? */
export const canAct = (ctx: Ctx, w: Unit): boolean =>
  !w.acted && !w.frozen && defOf(ctx.c, w).abilities.length > 0;
