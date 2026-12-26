// The region bosses (R-12.x proposals, docs/archive/workstreams/bosses.md): the Dredger, the Anchor and
// the Choir. Their intents reuse `line` and `flood`; this file holds what is new about them.

import { damage, houseHit } from './damage';
import { forcedMove } from './force';
import { opposite } from './geom';
import { type Ctx, canFreeze, defOf, tileAt, unitAt } from './state';
import type { AttackDef, Coord, Dir, Intent, Unit } from './types';

/** A boss at or below half its HP is wounded: its attack grows (R-12.x.0). */
export const isWounded = (u: Unit): boolean => WOUNDED_GROWS && u.hp * 2 <= u.maxHp;
/** Casual (D-032): a boss has one rule, so its attack no longer grows when it is wounded. */
const WOUNDED_GROWS: boolean = false;

/**
 * The line a unit telegraphs in `dir`. A wounded digger's line is one tile longer (the Dredger);
 * a wounded dragger drags one tile further (the Anchor).
 */
export function lineIntent(
  a: Extract<AttackDef, { kind: 'line' }>,
  u: Unit,
  boss: boolean,
  dir: Dir,
): Intent {
  const hurt = boss && isWounded(u);
  const length = a.length + (hurt && a.dig ? 1 : 0);
  const intent: Intent = { kind: 'line', dir, length, damage: a.damage, dig: a.dig };
  if (a.drag && a.drag > 0) intent.drag = a.drag + (hurt ? 1 : 0);
  if (a.both) intent.both = true;
  return intent;
}

/** Does a flood-singer sing frost this turn? The Choir: flood on odd turns, frost on even. */
export const singsFrost = (ctx: Ctx, a: Extract<AttackDef, { kind: 'flood' }>): boolean =>
  a.frost === true && ctx.s.turn % 2 === 0;

/** Is a boss standing on (x, y)? */
function bossOn(ctx: Ctx, x: number, y: number): boolean {
  const v = unitAt(ctx.s, x, y);
  return v !== null && defOf(ctx.c, v).boss;
}

/**
 * Value of a frost song's tiles (R-11.4 step 3 for frost): water turned to ice +1, a wright on
 * that water +2, another Drowned in the 2x2 -10. Frost never hits houses. `occ` reads the unit on a tile as the
 * AI would (the singer at its destination).
 */
export function frostValue(
  ctx: Ctx,
  tiles: Coord[],
  self: Unit,
  occ: (x: number, y: number) => Unit | null,
): number {
  let v = 0;
  for (const p of tiles) {
    const t = tileAt(ctx.s, p.x, p.y);
    const o = occ(p.x, p.y);
    const bossHere = o !== null && defOf(ctx.c, o).boss;
    if (t.kind === 'water' && !bossHere) v += 1;
    if (o && o !== self) v += o.side === 'wright' ? (t.kind === 'water' ? 2 : 0) : -10;
  }
  return v;
}

/**
 * Resolve a frost song on its 2x2, in reading order: water becomes ice unless a boss stands in it
 * (houses and dry ground are untouched); a non-flier unit standing on that water freezes (if it can).
 */
export function frostSong(ctx: Ctx, tiles: Coord[]): void {
  const s = ctx.s;
  for (const p of tiles) {
    const t = tileAt(s, p.x, p.y);
    if (t.kind !== 'water' || bossOn(ctx, p.x, p.y)) continue;
    t.kind = 'ice';
    ctx.ev.push({ type: 'tile', at: p, from: 'water', to: 'ice', cause: 'frost' });
    const u = unitAt(s, p.x, p.y);
    if (u && !u.frozen && !defOf(ctx.c, u).flier && canFreeze(ctx.c, u)) {
      u.frozen = true;
      // The song's ice holds a wright through the next player turn (R-11.7f).
      if (u.side === 'wright') u.iceHolds = true;
      ctx.ev.push({ type: 'freeze', unit: u.id, at: { x: u.x, y: u.y }, cause: 'frost' });
    }
  }
}

/**
 * What the Anchor's chain catches along its line: the first unit (not the Anchor) or house, or
 * null. Terrain doesn't stop it. `occ` reads the unit on a tile.
 */
export function chainCatch(
  ctx: Ctx,
  self: Unit,
  tiles: Coord[],
  occ: (x: number, y: number) => Unit | null,
): { at: Coord; unit: Unit | null } | null {
  for (const p of tiles) {
    const v = occ(p.x, p.y);
    if (v && v !== self) return { at: p, unit: v };
    if (tileAt(ctx.s, p.x, p.y).kind === 'house') return { at: p, unit: null };
  }
  return null;
}

/** Value of a chain option (R-11.4 step 3): only what it catches counts. */
export function chainValue(
  ctx: Ctx,
  tiles: Coord[],
  self: Unit,
  occ: (x: number, y: number) => Unit | null,
): number {
  const hit = chainCatch(ctx, self, tiles, occ);
  if (!hit) return 0;
  if (!hit.unit) return 10;
  return hit.unit.side === 'wright' ? 6 : -10;
}

/**
 * The Anchor's chain (R-12.x proposal): it catches the first unit or house along the line. A
 * house is hit. A unit takes the line's damage (if any), then is dragged `drag` tiles back toward
 * the Anchor (R-6, cause `drag`); one dragged into the Anchor bumps it, 1 to each.
 */
export function anchorChain(
  ctx: Ctx,
  self: Unit,
  dir: Dir,
  dmg: number,
  drag: number,
  tiles: Coord[],
): void {
  const s = ctx.s;
  const hit = chainCatch(ctx, self, tiles, (x, y) => unitAt(s, x, y));
  if (!hit) return;
  if (!hit.unit) {
    houseHit(ctx, hit.at.x, hit.at.y, 'attack');
    return;
  }
  const v = hit.unit;
  if (dmg > 0) damage(ctx, v, dmg, 'attack');
  if (s.units.includes(v)) forcedMove(ctx, v, opposite(dir), drag, 'drag');
}
