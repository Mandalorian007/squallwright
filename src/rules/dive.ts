// bosses14: the boss's dive, its one mid-fight phase (docs/design/bosses14.md).
//
// When the bosses' summed HP first falls to half (`BattleState.dive.at`), the hit that crosses
// stops there (the rest is lost), every boss dives and the dive calls `calls` Drowned: they surface
// at once on the free spawn tiles farthest from the houses, so the player always has something to
// hit, and like any fresh Drowned they telegraph in the enemy phase and strike a turn later. While
// under, a boss takes no damage, can't be frozen, sets no intent, and no scheduled wave is marked.
// When every called Drowned is sunk the bosses rise; they telegraph again in the next enemy phase,
// so a rise never brings an attack the board didn't show.
//
// One rule for every boss that has `dive` (clarity is a veto): the Dredger, the Anchor, the Choir.
// The Eye keeps its own Maelstrom-to-Engine phase and no dive (docs/design/bosses14.md).

import { freshId, makeDrowned } from './drowned';
import { pickWeighted } from './rng';
import { type Ctx, defOf, inBounds, tileAt, unitAt } from './state';
import type { Coord, SpawnMark, Unit, UnitDefId } from './types';

const diver = (ctx: Ctx, u: Unit): boolean => {
  const d = defOf(ctx.c, u);
  return u.side === 'drowned' && d.boss && d.dive != null;
};

/** The bosses' summed HP: what the dive's threshold reads. */
export function diveStrength(ctx: Ctx): number {
  let n = 0;
  for (const u of ctx.s.units) if (diver(ctx, u)) n += u.hp;
  return n;
}

/**
 * Arm the dive from the bosses on the board (battle start, or the Engine waking): half their
 * content HP. A state already at or under half (a mid-battle start) counts as done.
 */
export function armDive(ctx: Ctx): void {
  let full = 0;
  let calls = 0;
  let def: UnitDefId | undefined;
  for (const u of ctx.s.units) {
    if (!diver(ctx, u)) continue;
    const d = defOf(ctx.c, u);
    full += d.hp;
    calls = Math.max(calls, d.dive!.calls);
    def ??= d.dive!.def;
  }
  if (full === 0) return;
  const at = Math.floor(full / 2);
  ctx.s.dive = { at, calls, state: diveStrength(ctx) <= at ? 'done' : 'ready' };
  if (def) ctx.s.dive.def = def;
}

/**
 * The damage a hit may do once the dive is read: 0 on a submerged boss; on the hit that crosses
 * half, only down to half. `cross` is true when this hit starts the dive.
 */
export function diveCap(ctx: Ctx, u: Unit, amount: number): { amount: number; cross: boolean } {
  if (u.submerged) return { amount: 0, cross: false };
  const dv = ctx.s.dive;
  if (!dv || dv.state !== 'ready' || amount <= 0 || !diver(ctx, u)) return { amount, cross: false };
  const room = diveStrength(ctx) - dv.at;
  // A hit that can only sink this boss (one of the Choir) without reaching half is no crossing.
  if (amount < room || room > u.hp) return { amount, cross: false };
  return { amount: Math.max(0, room), cross: true };
}

/** Free spawn-zone ground for the called Drowned, in reading order. */
function freeZone(ctx: Ctx): Coord[] {
  const s = ctx.s;
  const out: Coord[] = [];
  const zone = s.spawnZone.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  for (const p of zone) {
    if (!inBounds(s, p.x, p.y) || tileAt(s, p.x, p.y).kind !== 'ground') continue;
    if (unitAt(s, p.x, p.y)) continue;
    if (s.spawns.some((m) => m.x === p.x && m.y === p.y)) continue;
    if (out.some((q) => q.x === p.x && q.y === p.y)) continue;
    out.push({ x: p.x, y: p.y });
  }
  return out;
}

/** The dive: every boss goes under, its intent is dropped, and the called marks go down. */
export function startDive(ctx: Ctx, by: Unit): void {
  const s = ctx.s;
  const dv = s.dive;
  if (!dv || dv.state !== 'ready') return;
  dv.state = 'under';
  const units: string[] = [];
  for (const u of s.units) {
    if (!diver(ctx, u)) continue;
    u.submerged = true;
    units.push(u.id);
    if (u.intent) {
      u.intent = null;
      ctx.ev.push({ type: 'intent', unit: u.id, intent: null });
    }
  }
  // The called Drowned come up on the free spawn tiles farthest from any house (reading order
  // breaks ties): no dice, and the shore gets a turn to answer them.
  const houses: Coord[] = [];
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++) if (tileAt(s, x, y).kind === 'house') houses.push({ x, y });
  const far = (p: Coord): number => {
    let d = 99;
    for (const h of houses) d = Math.min(d, Math.abs(h.x - p.x) + Math.abs(h.y - p.y));
    return d;
  };
  const cands = freeZone(ctx)
    .map((p, i) => ({ p, d: far(p), i }))
    .sort((a, b) => b.d - a.d || a.i - b.i)
    .map((e) => e.p);
  const pool = dv.def
    ? [{ item: dv.def, weight: 1 }]
    : s.enemyPool.length > 0
      ? s.enemyPool.map((e) => ({ item: e.def, weight: e.weight }))
      : [{ item: 'beetle' as UnitDefId, weight: 1 }];
  const marks: SpawnMark[] = [];
  for (const p of cands.slice(0, dv.calls)) {
    marks.push({
      x: p.x,
      y: p.y,
      def: pickWeighted(s.rng.spawn, pool),
      hidden: false,
      called: true,
    });
  }
  ctx.ev.push({ type: 'bossDive', units, def: by.def, marks });
  // The called Drowned surface at once, so the player always has something to hit while the
  // boss is under; like any fresh Drowned they telegraph in the enemy phase and strike a turn on.
  for (const m of marks) {
    const def = ctx.c.units[m.def];
    if (!def) throw new RangeError(`unknown called def ${m.def}`);
    const nu = makeDrowned(ctx, def, freshId(ctx), m.x, m.y);
    nu.called = true;
    s.units.push(nu);
    ctx.ev.push({ type: 'surface', unit: nu.id, def: nu.def, at: { x: m.x, y: m.y } });
  }
  riseCheck(ctx);
}

/** The bosses rise once nothing they called is left: no called Drowned and no called mark. */
export function riseCheck(ctx: Ctx): void {
  const s = ctx.s;
  const dv = s.dive;
  if (!dv || dv.state !== 'under') return;
  if (s.units.some((u) => u.called) || s.spawns.some((m) => m.called)) return;
  dv.state = 'done';
  const units: string[] = [];
  let def: UnitDefId | null = null;
  for (const u of s.units) {
    if (!u.submerged) continue;
    delete u.submerged;
    units.push(u.id);
    def ??= u.def;
  }
  if (def) ctx.ev.push({ type: 'bossRise', units, def });
}
