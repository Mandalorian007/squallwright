// The wrights' abilities (R-4.4) and upgrades (R-4.5): targets and resolution.

import { damage } from './damage';
import { forcedMove, hurl } from './force';
import { DIRS, DX, DY, dirTo, leftOf, opposite, rightOf } from './geom';
import { strike } from './lightning';
import { type Ctx, canFreeze, defOf, hasUpgrade, inBounds, tileAt, unitAt } from './state';
import type { AbilityDef, AbilityId, Content, Coord, Dir, Unit, UpgradeId } from './types';

/** Extra Bolt range with the Grounded upgrade (shown to players as "Long reach"). */
export const GROUNDED_REACH = 2;
/** Headwind with the hurl (kit11): Gust's slam deals this much more. */
export const HEADWIND_IMPACT = 1;
/** Glacier with the lance (kit17): the unit behind Rime's target takes this (a Drowned) and freezes. */
export const GLACIER_BITE = 1;
/** unlocks21, Gale: Gust reaches this much further. */
export const GALE_REACH = 1;
/** unlocks21, Hoarfrost: Rime's lance hits the Drowned it freezes for this much more. */
export const HOARFROST_BITE = 1;

/**
 * An ability's farthest reach with the squad's upgrades (Long reach on Bolt, Gale on Gust). The
 * targets, the HUD's stat line and the board's dim lane all read this one sum.
 */
export function reachBonus(ability: AbilityId, upgrades: readonly UpgradeId[]): number {
  if (ability === 'bolt' && upgrades.includes('grounded')) return GROUNDED_REACH;
  if (ability === 'gust' && upgrades.includes('gale')) return GALE_REACH;
  return 0;
}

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
  // The Grounded upgrade, repurposed (D-032: every bolt is grounded now): Bolt reaches 2 further.
  const maxRange = a.maxRange + reachBonus('bolt', s.upgrades);
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = a.minRange; k <= maxRange; k++) {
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
  if (abilityDef(ctx.c, 'gust').style === 'hurl')
    return firstUnitTargets(ctx, w, 'gust', () => true);
  const out: Target[] = [];
  for (const d of DIRS) {
    const x = w.x + DX[d];
    const y = w.y + DY[d];
    if (inBounds(ctx.s, x, y)) out.push({ x, y, dir: d });
  }
  return out;
}

/**
 * The first unit `ok` accepts in each direction, minRange–maxRange away; units it rejects, terrain
 * and water don't stop the search (kit11: the hurl takes any unit, the lance only a Drowned).
 */
function firstUnitTargets(ctx: Ctx, w: Unit, id: AbilityId, ok: (u: Unit) => boolean): Target[] {
  const a = abilityDef(ctx.c, id);
  const maxRange = a.maxRange + reachBonus(id, ctx.s.upgrades);
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = 1; k <= maxRange; k++) {
      const x = w.x + DX[d] * k;
      const y = w.y + DY[d] * k;
      if (!inBounds(ctx.s, x, y)) break;
      const u = unitAt(ctx.s, x, y);
      if (!u || !ok(u)) continue;
      if (k >= a.minRange) out.push({ x, y, dir: d });
      break;
    }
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

/**
 * kit17: may Rime's lance freeze this unit? A Drowned that isn't a boss or under water, or a boss
 * whose weak spot is the ice (the Anchor's chain); any hero. Never one already frozen.
 */
export function lanceFreezable(ctx: Ctx, u: Unit): boolean {
  if (u.frozen || u.submerged) return false;
  if (u.side === 'wright') return true;
  const def = defOf(ctx.c, u);
  if (def.boss) return def.exploit === 'chainFreeze';
  return canFreeze(ctx.c, u);
}

/**
 * kit17 (R-4.4k): the lance's targets, the first unit 1–4 ahead in each direction, Drowned or
 * hero, if the lance may freeze it (`lanceFreezable`). Anything else first in line blocks it.
 */
function lanceTargets(ctx: Ctx, w: Unit): Target[] {
  const a = abilityDef(ctx.c, 'rime');
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = 1; k <= a.maxRange; k++) {
      const x = w.x + DX[d] * k;
      const y = w.y + DY[d] * k;
      if (!inBounds(ctx.s, x, y)) break;
      const u = unitAt(ctx.s, x, y);
      if (!u) continue;
      if (k >= a.minRange && lanceFreezable(ctx, u)) out.push({ x, y, dir: d });
      break;
    }
  }
  return out;
}

/**
 * Rime: in each direction, the first tile 1–3 away that holds a unit or is water (R-4.4). It is
 * the target if it is a legal Rime tile on its own; otherwise (a frozen unit, the Engine or the
 * Anchor) that direction has none. Terrain doesn't stop the frost. N, E, S, W.
 */
function rimeTargets(ctx: Ctx, w: Unit): Target[] {
  const a = abilityDef(ctx.c, 'rime');
  if (a.style === 'lance') return lanceTargets(ctx, w);
  const out: Target[] = [];
  for (const d of DIRS) {
    for (let k = 1; k <= a.maxRange; k++) {
      const x = w.x + DX[d] * k;
      const y = w.y + DY[d] * k;
      if (!inBounds(ctx.s, x, y)) break;
      if (!unitAt(ctx.s, x, y) && tileAt(ctx.s, x, y).kind !== 'water') continue;
      if (k >= a.minRange && rimeable(ctx, x, y)) out.push({ x, y, dir: d });
      break;
    }
  }
  return out;
}

/** Every legal target of `ability` for wright `w`, in canonical order (R-13.4). */
export function targetsOf(ctx: Ctx, w: Unit, ability: AbilityId): Target[] {
  return ABILITY_HANDLERS[ability].targets(ctx, w);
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

/**
 * Rime at (x, y): a Drowned is hit first (R-4.4; it isn't frozen yet, so no shatter), and if it
 * lives it is frozen. A wright is only frozen. Empty water becomes ice.
 */
function rimeTile(ctx: Ctx, x: number, y: number): void {
  const u = unitAt(ctx.s, x, y);
  if (u) {
    if (u.side === 'drowned') {
      const hit = abilityDef(ctx.c, 'rime').damage;
      if (hit > 0) damage(ctx, u, hit, 'rime');
      if (!ctx.s.units.includes(u)) return;
      // A boss hit to its next phase is no longer the unit Rime aimed at (R-11.8).
      if (u.frozen || !canFreeze(ctx.c, u)) return;
    }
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

/**
 * Gust as a hurl (kit11, R-4.4k): the first unit ahead flies until it slams into something
 * (`force.ts:hurl`, R-6.7). A wright is only nudged one tile, so Gust still rescues. Crosswind
 * then pushes the unit on each side of Osric one tile outward.
 */
function gustHurl(ctx: Ctx, w: Unit, t: Target): void {
  const s = ctx.s;
  const a = abilityDef(ctx.c, 'gust');
  const u = unitAt(s, t.x, t.y);
  if (u?.side === 'wright') forcedMove(ctx, u, t.dir, 1, 'gust');
  else if (u) hurl(ctx, u, t.dir, a.damage + (hasUpgrade(s, 'headwind') ? HEADWIND_IMPACT : 0));
  if (!hasUpgrade(s, 'crosswind')) return;
  for (const side of [leftOf(t.dir), rightOf(t.dir)]) {
    const x = w.x + DX[side];
    const y = w.y + DY[side];
    if (!inBounds(s, x, y) || !s.units.includes(w)) continue;
    const v = unitAt(s, x, y);
    if (v) forcedMove(ctx, v, side, 1, 'crosswind');
  }
}

/**
 * Rime as a lance (kit17, R-4.4k): Hesper's control and shield. The first unit ahead freezes.
 * A Drowned takes the lance's hit first (it isn't frozen yet, so nothing shatters), then, if it
 * lives, stays frozen: it skips its attack this turn, blocks a chain, and the next hit shatters it
 * for 2 more (R-5). A hero frozen by it is shielded: it can't be hurt this turn but can't move or
 * act either (R-8.3). With Glacier the next unit behind the target on the line freezes too.
 */
function rimeLance(ctx: Ctx, w: Unit, t: Target): void {
  const s = ctx.s;
  const a = abilityDef(ctx.c, 'rime');
  const u = unitAt(s, t.x, t.y);
  if (!u) return;
  lanceFreeze(ctx, u, a.damage + (hasUpgrade(s, 'hoarfrost') ? HOARFROST_BITE : 0));
  if (!hasUpgrade(s, 'glacier')) return;
  for (let k = Math.abs(t.x - w.x) + Math.abs(t.y - w.y) + 1; k <= a.maxRange; k++) {
    const x = w.x + DX[t.dir] * k;
    const y = w.y + DY[t.dir] * k;
    if (!inBounds(s, x, y)) break;
    const v = unitAt(s, x, y);
    if (!v || v === u) continue;
    if (lanceFreezable(ctx, v)) lanceFreeze(ctx, v, GLACIER_BITE);
    break;
  }
}

/** One unit the lance freezes: a Drowned takes `hit` first; a hero is only frozen. */
function lanceFreeze(ctx: Ctx, u: Unit, hit: number): void {
  const s = ctx.s;
  if (u.side === 'drowned') {
    if (hit > 0) damage(ctx, u, hit, 'rime');
    // A boss hit to its next phase is no longer the unit the lance aimed at (R-11.8).
    if (!s.units.includes(u) || !lanceFreezable(ctx, u)) return;
  }
  u.frozen = true;
  // A frozen wright can neither move nor act for the rest of the turn (R-8.3).
  if (u.side === 'wright') u.acted = true;
  ctx.ev.push({ type: 'freeze', unit: u.id, at: { x: u.x, y: u.y }, cause: 'rime' });
}

/** Resolve one ability use (the target has been validated). */
export function resolveAbility(ctx: Ctx, w: Unit, ability: AbilityId, t: Target): void {
  ctx.ev.push({
    type: 'cast',
    unit: w.id,
    ability,
    target: { x: t.x, y: t.y },
    dir: t.dir,
  });
  ABILITY_HANDLERS[ability].apply(ctx, w, t);
}

function boltApply(ctx: Ctx, w: Unit, t: Target): void {
  const a = abilityDef(ctx.c, 'bolt');
  strike(ctx, t.x, t.y, a.damage, 'bolt', { x: w.x, y: w.y });
}

function gustApply(ctx: Ctx, w: Unit, t: Target): void {
  const s = ctx.s;
  const d = t.dir;
  const a = abilityDef(ctx.c, 'gust');
  if (a.style === 'hurl') {
    gustHurl(ctx, w, t);
    return;
  }
  const steps = hasUpgrade(s, 'headwind') ? 2 : 1;
  // The line: farthest first (R-6.3). Terrain doesn't stop the wind.
  const line: Coord[] = [];
  for (let k = a.size; k >= 1; k--) line.push({ x: w.x + DX[d] * k, y: w.y + DY[d] * k });
  const movers = unitsOn(ctx, line);
  // The wind hits the first unit in the line (nearest Osric) before anything moves.
  const first = movers[movers.length - 1];
  if (first && a.damage > 0) damage(ctx, first, a.damage, 'gust');
  for (const u of movers) {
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
}

function draftApply(ctx: Ctx, w: Unit, t: Target): void {
  const s = ctx.s;
  const d = t.dir;
  // A Drowned is hit for `damage`; then the unit is pulled up to `size` tiles toward Osric,
  // never into him (R-4.4).
  // Ice and frozen units slide on as any push does.
  const a = abilityDef(ctx.c, 'draft');
  const u = unitAt(s, t.x, t.y);
  const dist = Math.abs(t.x - w.x) + Math.abs(t.y - w.y);
  if (!u) return;
  // The yank: a pulled Drowned takes its hit first, then (if it lives) is pulled. A wright is
  // only pulled, so Draft still rescues.
  if (a.damage > 0 && u.side === 'drowned') damage(ctx, u, a.damage, 'draft');
  if (s.units.includes(u)) forcedMove(ctx, u, opposite(d), Math.min(a.size, dist - 1), 'draft');
}

function rimeApply(ctx: Ctx, w: Unit, t: Target): void {
  const s = ctx.s;
  const d = t.dir;
  if (abilityDef(ctx.c, 'rime').style === 'lance') {
    rimeLance(ctx, w, t);
    return;
  }
  rimeTile(ctx, t.x, t.y);
  // Glacier: the tile behind the target too, if it is a legal Rime tile on its own.
  if (hasUpgrade(s, 'glacier')) {
    const x = t.x + DX[d];
    const y = t.y + DY[d];
    if (rimeable(ctx, x, y)) rimeTile(ctx, x, y);
  }
}

/**
 * The ability table (wave 19 registry): each ability's legal targets (R-13.4) and its effect,
 * one entry per `AbilityId`. A new ability is one entry here (tsc fails until it is added) plus
 * its abilities.json def. Previews run the same `apply` on a clone, so they stay true (D-039).
 */
interface AbilityHandler {
  targets(ctx: Ctx, w: Unit): Target[];
  apply(ctx: Ctx, w: Unit, t: Target): void;
}

const ABILITY_HANDLERS: Readonly<Record<AbilityId, AbilityHandler>> = {
  bolt: { targets: boltTargets, apply: boltApply },
  gust: { targets: gustTargets, apply: gustApply },
  draft: { targets: draftTargets, apply: draftApply },
  rime: { targets: rimeTargets, apply: rimeApply },
};

/** Every ability, in the canonical legal-action order (R-13.4): the table's order. */
export const ABILITY_ORDER = Object.keys(ABILITY_HANDLERS) as readonly AbilityId[];

/** Can this wright still act this turn? */
export const canAct = (ctx: Ctx, w: Unit): boolean =>
  !w.acted && !w.frozen && defOf(ctx.c, w).abilities.length > 0;
