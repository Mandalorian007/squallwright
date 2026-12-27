// The Drowned (R-11): telegraph AI (P-23), attacks, spawn marks and surfacing.

import { anchorChain, chainValue, frostSong, frostValue, lineIntent, singsFrost } from './bosses';
import { damage, houseHit } from './damage';
import { battleDifficulty } from './difficulty';
import { riseCheck } from './dive';
import { eat } from './force';
import { chebyshev, DIRS, DX, DY, manhattan, opposite } from './geom';
import { strike, unitsReached } from './lightning';
import { nextInt, pickWeighted, shuffle } from './rng';
import {
  type Ctx,
  conducts,
  defOf,
  footprint,
  inBounds,
  marksThisTurn,
  tileAt,
  unitAt,
  unitById,
} from './state';
import type { Coord, Dir, Intent, Unit, UnitDef } from './types';

/** A unit standing on a spawn mark takes this when the Drowned try to rise there (R-9). */
export const SPAWN_BLOCK_DAMAGE = 1;

// ---------------------------------------------------------------------------------------------
// Act order (R-10.6): bosses first by order, then the others by order.
// ---------------------------------------------------------------------------------------------

export function actOrder(ctx: Ctx): Unit[] {
  const ds = ctx.s.units.filter((u) => u.side === 'drowned');
  const boss = (u: Unit) => (defOf(ctx.c, u).boss ? 0 : 1);
  return ds.sort((a, b) => boss(a) - boss(b) || a.order - b.order);
}

// ---------------------------------------------------------------------------------------------
// Movement (R-11.4 step 1)
// ---------------------------------------------------------------------------------------------

interface Dest {
  at: Coord;
  path: Coord[];
}

/**
 * Tiles a Drowned can reach in ≤ move steps (BFS, neighbours in direction order): it may pass
 * through Drowned, never through wrights; it stops only on an empty tile; fliers may cross and
 * stop over chasm. Its own tile is always included. Reading order.
 */
function destinations(ctx: Ctx, u: Unit, def: UnitDef): Dest[] {
  const s = ctx.s;
  const own: Dest = { at: { x: u.x, y: u.y }, path: [{ x: u.x, y: u.y }] };
  if (u.mired || u.frozen || def.move <= 0 || u.size !== 1) return [own];
  const w = s.width;
  const prev = new Int16Array(s.width * s.height).fill(-1);
  const dist = new Int16Array(s.width * s.height).fill(-1);
  const start = u.y * w + u.x;
  dist[start] = 0;
  const queue = [start];
  const out: Dest[] = [own];
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi]!;
    const cx = i % w;
    const cy = (i - cx) / w;
    if (dist[i]! >= def.move) continue;
    for (const d of DIRS) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (!inBounds(s, nx, ny)) continue;
      const ni = ny * w + nx;
      if (dist[ni]! >= 0) continue;
      const k = tileAt(s, nx, ny).kind;
      if (!(k === 'ground' || k === 'water' || k === 'ice' || (k === 'chasm' && def.flier)))
        continue;
      const v = unitAt(s, nx, ny);
      if (v && v !== u && v.side === 'wright') continue;
      dist[ni] = dist[i]! + 1;
      prev[ni] = i;
      queue.push(ni);
      if (!v) {
        const path: Coord[] = [];
        for (let j = ni; j >= 0; j = j === start ? -1 : prev[j]!) {
          path.push({ x: j % w, y: Math.floor(j / w) });
        }
        path.reverse();
        out.push({ at: { x: nx, y: ny }, path });
      }
    }
  }
  return out.sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x);
}

// ---------------------------------------------------------------------------------------------
// Options and values (R-11.4 steps 2-3)
// ---------------------------------------------------------------------------------------------

/** The two axes of a chain thrown both ways, by first direction (bosstune R-12.2x amendment). */
const AXES: readonly Dir[] = ['N', 'E'];

/** Tiles an intent would hit if the unit stood at `from` (relative intents follow the unit). */
export function intentTiles(ctx: Ctx, intent: Intent, from: Coord, u: Unit): Coord[] {
  const s = ctx.s;
  switch (intent.kind) {
    case 'melee': {
      const x = from.x + intent.dx;
      const y = from.y + intent.dy;
      return inBounds(s, x, y) ? [{ x, y }] : [];
    }
    case 'sweep': {
      // The front tile, then its neighbours across the swing (left then right of a north swing).
      const fx = from.x + intent.dx;
      const fy = from.y + intent.dy;
      const out: Coord[] = [];
      for (const k of [0, -1, 1]) {
        const x = fx + k * Math.abs(intent.dy);
        const y = fy + k * Math.abs(intent.dx);
        if (inBounds(s, x, y)) out.push({ x, y });
      }
      return out;
    }
    case 'lob':
      return inBounds(s, intent.x, intent.y) ? [{ x: intent.x, y: intent.y }] : [];
    case 'flood': {
      const out: Coord[] = [];
      for (let y = intent.y; y < intent.y + 2; y++)
        for (let x = intent.x; x < intent.x + 2; x++) if (inBounds(s, x, y)) out.push({ x, y });
      return out;
    }
    case 'pull':
      return ringOf(ctx, u);
    case 'line': {
      const out = lineTiles(ctx, intent.dir, intent.length, from, u);
      // A chain thrown both ways: `dir`'s tiles first, then the opposite way's.
      if (intent.both) out.push(...lineTiles(ctx, opposite(intent.dir), intent.length, from, u));
      return out;
    }
    case 'strikes':
      return intent.tiles.map((t) => ({ x: t.x, y: t.y }));
  }
}

/**
 * A line's tiles in one direction: from the footprint's edge on the side it faces, along its top
 * row or left column (the same tiles the board draws), on the board.
 */
export function lineTiles(ctx: Ctx, dir: Dir, length: number, from: Coord, u: Unit): Coord[] {
  const dx = DX[dir];
  const dy = DY[dir];
  const sx = dx > 0 ? from.x + u.size - 1 : from.x;
  const sy = dy > 0 ? from.y + u.size - 1 : from.y;
  const out: Coord[] = [];
  for (let k = 1; k <= length; k++) {
    const x = sx + dx * k;
    const y = sy + dy * k;
    if (inBounds(ctx.s, x, y)) out.push({ x, y });
  }
  return out;
}

/** The 12 tiles at Chebyshev distance 1 from a footprint (R-11.8), on the board, reading order. */
export function ringOf(ctx: Ctx, u: Unit): Coord[] {
  const out: Coord[] = [];
  for (let y = u.y - 1; y <= u.y + u.size; y++) {
    for (let x = u.x - 1; x <= u.x + u.size; x++) {
      const inside = x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size;
      if (!inside && inBounds(ctx.s, x, y)) out.push({ x, y });
    }
  }
  return out;
}

/** The unit on a tile as if `self` stood at `selfAt`. */
function occupant(ctx: Ctx, x: number, y: number, self: Unit, selfAt: Coord): Unit | null {
  if (x === selfAt.x && y === selfAt.y) return self;
  const v = unitAt(ctx.s, x, y);
  return v === self ? null : v;
}

/** Value V of an option (R-11.4 step 3). */
function optionValue(ctx: Ctx, intent: Intent, tiles: Coord[], self: Unit, selfAt: Coord): number {
  const s = ctx.s;
  let v = 0;
  const occ = (x: number, y: number) => occupant(ctx, x, y, self, selfAt);
  if (intent.kind === 'flood' && intent.frost) return frostValue(ctx, tiles, self, occ);
  if (intent.kind === 'line' && intent.drag) {
    if (!intent.both) return chainValue(ctx, tiles, self, occ);
    // Each way is its own chain: value what each one catches.
    const v1 = chainValue(ctx, lineTiles(ctx, intent.dir, intent.length, selfAt, self), self, occ);
    const back = lineTiles(ctx, opposite(intent.dir), intent.length, selfAt, self);
    return v1 + chainValue(ctx, back, self, occ);
  }
  for (const p of tiles) {
    const t = tileAt(s, p.x, p.y);
    const o = occupant(ctx, p.x, p.y, self, selfAt);
    if (intent.kind === 'flood') {
      // House +10, ground turned to water +1, a wright standing in it +2 (instead of +6, as floods
      // don't hurt), another Drowned -10 as for any option (R-11.4 step 3).
      if (t.kind === 'house') v += 10;
      else if (t.kind === 'ground') v += 1;
      if (o && o !== self) v += o.side === 'wright' ? 2 : -10;
      continue;
    }
    if (t.kind === 'house') v += 10;
    if (o && o !== self) v += o.side === 'wright' ? 6 : -10;
    if (intent.kind === 'line' && intent.dig && t.kind === 'ground') v += 1;
  }
  return v;
}

interface Option {
  dest: Dest;
  intent: Intent | null;
  score: number;
}

/** Every intent the unit could set from `at`, in option order (R-11.4 step 2). */
function optionsAt(ctx: Ctx, u: Unit, def: UnitDef, at: Coord): (Intent | null)[] {
  const s = ctx.s;
  const a = def.attack;
  switch (a.kind) {
    case 'melee': {
      const dmg = a.damage + (def.drinksLightning ? u.charge : 0);
      const out: Intent[] = [];
      for (const d of DIRS) {
        if (inBounds(s, at.x + DX[d], at.y + DY[d]))
          out.push({ kind: 'melee', dx: DX[d], dy: DY[d], damage: dmg });
      }
      return out;
    }
    case 'sweep': {
      const out: Intent[] = [];
      for (const d of DIRS)
        if (inBounds(s, at.x + DX[d], at.y + DY[d]))
          out.push({ kind: 'sweep', dx: DX[d], dy: DY[d], damage: a.damage });
      return out;
    }
    case 'lob': {
      const out: Intent[] = [];
      for (let y = 0; y < s.height; y++) {
        for (let x = 0; x < s.width; x++) {
          const c = chebyshev(at, { x, y });
          if (c >= a.minRange && c <= a.maxRange) out.push({ kind: 'lob', x, y, damage: a.damage });
        }
      }
      return out;
    }
    case 'flood': {
      const out: Intent[] = [];
      const frost = singsFrost(ctx, a);
      for (let y = 0; y + a.size <= s.height; y++) {
        for (let x = 0; x + a.size <= s.width; x++) {
          let near = false;
          for (let yy = y; yy < y + a.size && !near; yy++)
            for (let xx = x; xx < x + a.size && !near; xx++)
              if (chebyshev(at, { x: xx, y: yy }) <= a.reach) near = true;
          if (near) out.push(frost ? { kind: 'flood', x, y, frost } : { kind: 'flood', x, y });
        }
      }
      return out;
    }
    case 'line': {
      // A chain thrown both ways has two options, one per axis, named by its first direction in
      // direction order (N for north-south, E for east-west).
      if (a.both) return AXES.map((d) => lineIntent(a, u, def.boss, d));
      return DIRS.map((d) => lineIntent(a, u, def.boss, d));
    }
    case 'pull':
      return [{ kind: 'pull' }];
    case 'strikes':
    case 'none':
      return [null];
  }
}

/** Manhattan distance from p to the nearest house; to the nearest wright if none; else 0. */
function distToTarget(ctx: Ctx, p: Coord): number {
  const s = ctx.s;
  let best = Number.POSITIVE_INFINITY;
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++)
      if (tileAt(s, x, y).kind === 'house') best = Math.min(best, manhattan(p, { x, y }));
  if (best < Number.POSITIVE_INFINITY) return best;
  for (const u of s.units) if (u.side === 'wright') best = Math.min(best, manhattan(p, u));
  return best < Number.POSITIVE_INFINITY ? best : 0;
}

/** Does p conduct, judged by the tile alone (the Siphon itself would stand there)? */
function tileConducts(ctx: Ctx, p: Coord): boolean {
  const t = tileAt(ctx.s, p.x, p.y);
  return t.kind === 'water' || (t.kind === 'ground' && t.wet > 0);
}

/** The Engine's aim (R-11.8): 3 greedy strike tiles, valued by who their chain reaches now. */
function engineStrikes(ctx: Ctx, count: number): Coord[] {
  const s = ctx.s;
  const cands: Coord[] = [];
  const values: number[] = [];
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      const k = tileAt(s, x, y).kind;
      if (k === 'house' || k === 'rock' || k === 'mountain' || k === 'chasm') continue;
      const v = unitAt(s, x, y);
      if (v && defOf(ctx.c, v).boss) continue;
      cands.push({ x, y });
      let val = 0;
      for (const r of unitsReached(ctx, x, y)) val += r.side === 'wright' ? 6 : -3;
      values.push(val);
    }
  }
  const picked: Coord[] = [];
  const used = new Array<boolean>(cands.length).fill(false);
  for (let n = 0; n < count && picked.length < cands.length; n++) {
    let best = Number.NEGATIVE_INFINITY;
    const ties: number[] = [];
    for (let i = 0; i < cands.length; i++) {
      if (used[i]) continue;
      const v = values[i]!;
      if (v > best) {
        best = v;
        ties.length = 0;
        ties.push(i);
      } else if (v === best) ties.push(i);
    }
    const pickI = ties.length > 1 ? ties[nextInt(s.rng.ai, 0, ties.length - 1)]! : ties[0]!;
    used[pickI] = true;
    picked.push(cands[pickI]!);
  }
  return picked;
}

/** Telegraph one Drowned (R-10.2 step 1, R-11.4). */
export function telegraphUnit(ctx: Ctx, u: Unit): void {
  const s = ctx.s;
  const def = defOf(ctx.c, u);
  // bosses14: a submerged boss shows nothing and does nothing until it rises.
  if (u.submerged) {
    u.intent = null;
    return;
  }
  const wasMired = u.mired;
  if (wasMired) {
    u.mired = false;
    ctx.ev.push({ type: 'unmired', unit: u.id });
  }
  if (def.attack.kind === 'strikes') {
    const tiles = engineStrikes(ctx, def.attack.count);
    u.intent = { kind: 'strikes', tiles, damage: def.attack.damage };
    ctx.ev.push({ type: 'intent', unit: u.id, intent: u.intent });
    return;
  }
  const dests = wasMired
    ? [{ at: { x: u.x, y: u.y }, path: [{ x: u.x, y: u.y }] }]
    : destinations(ctx, u, def);
  const marked = (p: Coord) => s.spawns.some((m) => m.x === p.x && m.y === p.y);
  const best: Option[] = [];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const dest of dests) {
    const base =
      -distToTarget(ctx, dest.at) -
      (marked(dest.at) ? 2 : 0) +
      ((def.drinksLightning || def.conductive) && tileConducts(ctx, dest.at) ? 2 : 0);
    for (const intent of optionsAt(ctx, u, def, dest.at)) {
      const v = intent
        ? optionValue(ctx, intent, intentTiles(ctx, intent, dest.at, u), u, dest.at)
        : 0;
      const score = 100 * v + base;
      if (score > bestScore) {
        bestScore = score;
        best.length = 0;
        best.push({ dest, intent, score });
      } else if (score === bestScore) best.push({ dest, intent, score });
    }
  }
  const choice = best.length > 1 ? best[nextInt(s.rng.ai, 0, best.length - 1)]! : best[0]!;
  if (choice.dest.path.length > 1) {
    u.x = choice.dest.at.x;
    u.y = choice.dest.at.y;
    ctx.ev.push({ type: 'enemyMove', unit: u.id, path: choice.dest.path });
  }
  u.intent = choice.intent;
  ctx.ev.push({ type: 'intent', unit: u.id, intent: u.intent });
}

// ---------------------------------------------------------------------------------------------
// Attacks (R-11.2)
// ---------------------------------------------------------------------------------------------

/** Hit one tile for a melee/sweep/lob/line: a unit takes damage, a house is hit, else nothing. */
function hitTile(ctx: Ctx, p: Coord, dmg: number): void {
  const v = unitAt(ctx.s, p.x, p.y);
  if (v) {
    damage(ctx, v, dmg, 'attack');
    return;
  }
  if (tileAt(ctx.s, p.x, p.y).kind === 'house') houseHit(ctx, p.x, p.y, 'attack');
}

/** The way a unit pulled by the eye would move: toward the mouth. */
function towardMouth(p: Coord, m: Unit): Dir {
  if (p.y < m.y) return 'S';
  if (p.y >= m.y + m.size) return 'N';
  return p.x < m.x ? 'E' : 'W';
}

/** Resolve one Drowned's intent (R-10.4 step 5). The attack is spent afterwards. */
export function attackUnit(ctx: Ctx, u: Unit): void {
  const s = ctx.s;
  const intent = u.intent;
  if (!intent) return;
  if (u.frozen) {
    ctx.ev.push({ type: 'attackSkipped', unit: u.id, reason: 'frozen' });
    u.intent = null;
    return;
  }
  const def = defOf(ctx.c, u);
  // bossfeel15: a `mire` boss stuck in the water skips its attack.
  if (u.mired && def.exploit === 'mire') {
    ctx.ev.push({ type: 'attackSkipped', unit: u.id, reason: 'mired' });
    u.intent = null;
    return;
  }
  const tiles = intentTiles(ctx, intent, u, u);
  ctx.ev.push({ type: 'attack', unit: u.id, intent, tiles });
  u.intent = null;
  switch (intent.kind) {
    case 'melee': {
      const dmg =
        def.drinksLightning && def.attack.kind === 'melee'
          ? def.attack.damage + u.charge
          : intent.damage;
      if (def.drinksLightning) u.charge = 0;
      for (const p of tiles) hitTile(ctx, p, dmg);
      break;
    }
    case 'lob':
    case 'sweep':
      for (const p of tiles) hitTile(ctx, p, intent.damage);
      break;
    case 'flood':
      if (intent.frost) {
        frostSong(ctx, tiles);
        break;
      }
      for (const p of tiles) {
        const t = tileAt(s, p.x, p.y);
        if (t.kind === 'house') houseHit(ctx, p.x, p.y, 'flood');
        else if (t.kind === 'ground') {
          t.kind = 'water';
          t.wet = 0;
          ctx.ev.push({ type: 'tile', at: p, from: 'ground', to: 'water', cause: 'flood' });
        }
      }
      break;
    case 'pull': {
      const victims: Unit[] = [];
      for (const p of tiles) {
        const v = unitAt(s, p.x, p.y);
        if (v && v !== u && !victims.includes(v)) victims.push(v);
      }
      for (const v of victims) {
        if (!s.units.includes(v)) continue;
        if (defOf(ctx.c, v).boss) continue;
        if (v.frozen) {
          ctx.ev.push({
            type: 'pushResisted',
            unit: v.id,
            at: { x: v.x, y: v.y },
            dir: towardMouth(v, u),
            reason: 'frozen',
          });
          continue;
        }
        eat(ctx, v, u);
      }
      break;
    }
    case 'line':
      if (intent.drag) {
        if (!intent.both) {
          anchorChain(ctx, u, intent.dir, intent.damage, intent.drag, tiles);
          break;
        }
        // Both ways: `dir`'s chain, then the opposite one (if the Anchor still stands).
        for (const d of [intent.dir, opposite(intent.dir)]) {
          if (!s.units.includes(u)) break;
          const lane = lineTiles(ctx, d, intent.length, u, u);
          anchorChain(ctx, u, d, intent.damage, intent.drag, lane);
        }
        break;
      }
      for (const p of tiles) {
        hitTile(ctx, p, intent.damage);
        const t = tileAt(s, p.x, p.y);
        if (intent.dig && t.kind === 'ground') {
          t.kind = 'water';
          t.wet = 0;
          ctx.ev.push({ type: 'tile', at: p, from: 'ground', to: 'water', cause: 'dig' });
        }
      }
      break;
    case 'strikes':
      for (const p of tiles) strike(ctx, p.x, p.y, intent.damage, 'engine', { x: u.x, y: u.y });
      break;
  }
}

// ---------------------------------------------------------------------------------------------
// Spawns (R-11.3) and surfacing (R-10.4 step 6)
// ---------------------------------------------------------------------------------------------

// `marksThisTurn` lives in state.ts (the shore-clear win reads it, battles13); re-exported here.
export { marksThisTurn } from './state';

/** Place this turn's spawn marks (R-11.3), at most `spawnCap` minus the non-boss Drowned. */
export function placeSpawnMarks(ctx: Ctx): void {
  const s = ctx.s;
  if (s.turnLimit > 0 && s.turn >= s.turnLimit) return;
  // bosses14: while the bosses are under, their called Drowned are the only wave.
  if (s.dive?.state === 'under') return;
  let k = marksThisTurn(s);
  if (s.spawnCap !== undefined) {
    let n = s.spawns.length;
    for (const u of s.units) if (u.side === 'drowned' && !defOf(ctx.c, u).boss) n++;
    k = Math.min(k, s.spawnCap - n);
  }
  if (k <= 0 || s.enemyPool.length === 0) return;
  const zone = s.spawnZone.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const cands: Coord[] = [];
  for (const p of zone) {
    if (!inBounds(s, p.x, p.y)) continue;
    if (tileAt(s, p.x, p.y).kind !== 'ground') continue;
    if (unitAt(s, p.x, p.y)) continue;
    if (s.spawns.some((m) => m.x === p.x && m.y === p.y)) continue;
    if (cands.some((q) => q.x === p.x && q.y === p.y)) continue;
    cands.push({ x: p.x, y: p.y });
  }
  if (cands.length === 0) return;
  shuffle(s.rng.spawn, cands);
  const take = cands.slice(0, k);
  const pool = s.enemyPool.map((e) => ({ item: e.def, weight: e.weight }));
  for (const p of take) {
    s.spawns.push({ x: p.x, y: p.y, def: pickWeighted(s.rng.spawn, pool), hidden: false });
  }
}

export function freshId(ctx: Ctx): string {
  const s = ctx.s;
  for (;;) {
    const id = `d${s.nextUnitNum++}`;
    if (!unitById(s, id)) return id;
  }
}

/**
 * depth18 (R-11.1a): a Drowned's max HP here. A kind the region lists as `hardy` has +1 in its
 * regular battles; bosses and boss fights never change.
 */
export function drownedHp(ctx: Ctx, def: UnitDef): number {
  const s = ctx.s;
  if (def.boss || s.kind !== 'battle') return def.hp;
  // difficulty20 (R-14.7): Tempest's extra HP stacks with the region's hardy +1.
  const hardy = ctx.c.regions[s.regionId]?.hardy?.includes(def.id) ? 1 : 0;
  return def.hp + hardy + battleDifficulty(s).drownedHp;
}

/** Make a fresh Drowned unit from its def. */
export function makeDrowned(ctx: Ctx, def: UnitDef, id: string, x: number, y: number): Unit {
  const hp = drownedHp(ctx, def);
  return {
    id,
    def: def.id,
    side: 'drowned',
    x,
    y,
    size: def.size,
    hp,
    maxHp: hp,
    frozen: false,
    mired: false,
    charge: 0,
    order: ctx.s.nextOrder++,
    moved: false,
    acted: false,
    moveFrom: null,
    moveSeq: -1,
    intent: null,
    phase: 1,
  };
}

/** R-10.4 step 6: each mark blocks or surfaces, in placement order; then marks clear. */
export function surfaceStep(ctx: Ctx): void {
  const s = ctx.s;
  const marks = s.spawns;
  for (const m of marks) {
    const v = unitAt(s, m.x, m.y);
    if (v) {
      damage(ctx, v, SPAWN_BLOCK_DAMAGE, 'spawnBlock');
      ctx.ev.push({ type: 'spawnBlocked', at: { x: m.x, y: m.y }, by: v.id });
      continue;
    }
    const def = ctx.c.units[m.def];
    if (!def) throw new RangeError(`unknown spawn def ${m.def}`);
    const u = makeDrowned(ctx, def, freshId(ctx), m.x, m.y);
    s.units.push(u);
    if (m.called) u.called = true;
    ctx.ev.push({
      type: 'surface',
      unit: u.id,
      def: u.def,
      at: { x: m.x, y: m.y },
      ...(u.maxHp !== def.hp ? { hp: u.maxHp } : {}),
    });
  }
  s.spawns = [];
  // bosses14: a called mark a unit blocked leaves nothing to sink; the bosses may rise now.
  riseCheck(ctx);
}

/** Footprint tiles of all units, for tests and the Engine. */
export const allFootprints = (ctx: Ctx): Coord[] => ctx.s.units.flatMap(footprint);

/** Exported for the Siphon AI test. */
export const _conducts = conducts;
