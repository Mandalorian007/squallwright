// A battle: setup (R-10.1), the turn (R-10.2-R-10.4), wright actions (R-4, R-13) and legal actions.

import { findTarget, resolveAbility, targetsOf } from './abilities';
import { blankCard, buildDeck, drawCard, weatherStep } from './almanac';
import {
  actOrder,
  attackUnit,
  makeDrowned,
  placeSpawnMarks,
  surfaceStep,
  telegraphUnit,
} from './drowned';
import { DIRS, DX, DY } from './geom';
import { createRng, fork } from './rng';
import {
  BattleOver,
  type Ctx,
  checkWin,
  cloneBattle,
  defOf,
  fromSnapshot,
  hasAbility,
  illegal,
  inBounds,
  isWrightId,
  snapshotOf,
  tileAt,
  unitAt,
  unitById,
  WRIGHT_IDS,
  walkableKind,
  win,
} from './state';
import type {
  AbilityId,
  Action,
  BattleSetup,
  BattleState,
  Content,
  Coord,
  GameEvent,
  Tile,
  TileKind,
  Unit,
  WrightId,
} from './types';

// ---------------------------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------------------------

const LEGEND: Record<string, { kind: TileKind; wet: number }> = {
  g: { kind: 'ground', wet: 0 },
  d: { kind: 'ground', wet: 2 },
  w: { kind: 'water', wet: 0 },
  i: { kind: 'ice', wet: 0 },
  c: { kind: 'chasm', wet: 0 },
  r: { kind: 'rock', wet: 0 },
  M: { kind: 'mountain', wet: 0 },
  h: { kind: 'house', wet: 0 },
};

function wrightUnit(c: Content, id: WrightId, x: number, y: number): Unit {
  const def = c.units[id];
  if (!def) throw new RangeError(`content has no wright ${id}`);
  return {
    id,
    def: id,
    side: 'wright',
    x,
    y,
    size: 1,
    hp: def.hp,
    maxHp: def.hp,
    frozen: false,
    mired: false,
    charge: 0,
    order: 0,
    moved: false,
    acted: false,
    moveFrom: null,
    moveSeq: -1,
    intent: null,
    phase: 1,
  };
}

/** `newBattle(setup)` (C2, R-10.1). */
export function newBattle(c: Content, setup: BattleSetup): BattleState {
  const map = setup.map;
  const height = map.rows.length;
  const width = height > 0 ? map.rows[0]!.length : 0;
  const tiles: Tile[] = [];
  for (const row of map.rows) {
    if (row.length !== width) throw new RangeError(`map ${map.id}: ragged rows`);
    for (const ch of row) {
      const l = LEGEND[ch];
      if (!l) throw new RangeError(`map ${map.id}: unknown tile '${ch}'`);
      tiles.push({ kind: l.kind, wet: l.wet, hits: 0 });
    }
  }
  const region = c.regions[map.region];
  const root = createRng(setup.seed);
  const rng = {
    ai: fork(root, 'ai'),
    weather: fork(root, 'weather'),
    deck: fork(root, 'deck'),
    spawn: fork(root, 'spawn'),
  };
  const deckList = setup.deck ?? map.deck ?? region?.deck ?? [];
  const s: BattleState = {
    mapId: map.id,
    regionId: map.region,
    kind: map.kind,
    width,
    height,
    tiles,
    units: [],
    deploy: map.deploy.map((p) => ({ x: p.x, y: p.y })),
    spawnZone: map.spawnZone.map((p) => ({ x: p.x, y: p.y })),
    spawns: [],
    spawnSchedule: map.spawnSchedule.slice(),
    ...(map.spawnCycle ? { spawnCycle: map.spawnCycle.slice() } : {}),
    ...(map.spawnCap !== undefined ? { spawnCap: map.spawnCap } : {}),
    enemyPool: (setup.enemyPool ?? map.enemyPool ?? region?.enemyPool ?? []).map((e) => ({ ...e })),
    turn: 1,
    turnLimit: map.turnLimit,
    phase: 'deploy',
    glass: setup.glass,
    glassMax: setup.glassMax,
    almanac: { deck: buildDeck(deckList, rng.deck), discard: [], current: null, wideNext: false },
    upgrades: setup.upgrades.slice(),
    rewindsLeft: 1,
    turnStart: null,
    seq: 0,
    lastAbilitySeq: -1,
    nextOrder: 1,
    nextUnitNum: 1,
    rng,
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    result: null,
  };
  const ctx: Ctx = { c, s, ev: [] };

  const start = setup.start;
  if (!start) {
    // Deploy phase: the map's Drowned (order 1, 2, … in map order), wrights on the first three
    // deploy tiles.
    for (const m of map.units) {
      const def = c.units[m.def];
      if (!def) throw new RangeError(`map ${map.id}: unknown unit ${m.def}`);
      s.units.push(makeDrowned(ctx, def, `d${s.nextUnitNum++}`, m.x, m.y));
    }
    WRIGHT_IDS.forEach((id, i) => {
      const p = s.deploy[i];
      if (!p) throw new RangeError(`map ${map.id}: fewer than 3 deploy tiles`);
      s.units.push(wrightUnit(c, id, p.x, p.y));
    });
    return s;
  }

  // A mid-battle start (situations, dev scenes): the player phase of `turn`.
  s.turn = start.turn;
  for (const su of start.units) {
    const def = c.units[su.def];
    if (!def) throw new RangeError(`start: unknown unit ${su.def}`);
    let u: Unit;
    if (def.side === 'wright') {
      if (!isWrightId(su.id)) throw new RangeError(`start: wright id ${su.id}`);
      u = wrightUnit(c, su.id, su.x, su.y);
      u.def = def.id;
    } else {
      u = makeDrowned(ctx, def, su.id, su.x, su.y);
    }
    if (su.hp !== undefined) u.hp = su.hp;
    if (su.intent !== undefined) u.intent = su.intent ? { ...su.intent } : null;
    if (su.frozen) u.frozen = true;
    s.units.push(u);
  }
  // Numeric ids already used must not be handed out again.
  for (const u of s.units) {
    const m = /^d(\d+)$/.exec(u.id);
    if (m) s.nextUnitNum = Math.max(s.nextUnitNum, Number(m[1]) + 1);
  }
  s.spawns = start.spawns.map((m) => ({ ...m }));
  s.almanac.current = {
    ...start.card,
    bands: start.card.bands.slice(),
    marks: start.card.marks.map((m) => ({ ...m })),
  };
  for (const w of start.wet ?? []) {
    const t = tileAt(s, w.x, w.y);
    if (t.kind === 'ground') t.wet = w.turns;
  }
  s.phase = 'player';
  s.turnStart = snapshotOf(s);
  return s;
}

// ---------------------------------------------------------------------------------------------
// The turn (R-10.2, R-10.4)
// ---------------------------------------------------------------------------------------------

const stepEv = (ctx: Ctx, step: Extract<GameEvent, { type: 'step' }>['step']): void => {
  ctx.ev.push({ type: 'step', step, turn: ctx.s.turn });
};

/** R-10.2: telegraph, almanac, then the player phase of `s.turn`. */
function beginTurn(ctx: Ctx): void {
  const s = ctx.s;
  stepEv(ctx, 'telegraph');
  for (const u of actOrder(ctx)) if (s.units.includes(u)) telegraphUnit(ctx, u);
  placeSpawnMarks(ctx);
  // The card is rolled now (its own stream) so Fog's hiding is known before the marks are shown:
  // `spawnMarked` lists only the marks the player may see.
  const { card, reshuffled } = drawCard(ctx);
  const visible = s.spawns.filter((m) => !m.hidden).map((m) => ({ ...m }));
  if (visible.length > 0) ctx.ev.push({ type: 'spawnMarked', marks: visible });
  stepEv(ctx, 'almanac');
  ctx.ev.push({ type: 'almanacDraw', card, reshuffled });
  stepEv(ctx, 'player');
  for (const u of s.units) {
    if (u.side !== 'wright') continue;
    u.moved = false;
    u.acted = false;
    u.moveFrom = null;
    u.moveSeq = -1;
  }
  s.lastAbilitySeq = -1;
  s.phase = 'player';
  s.turnStart = snapshotOf(s);
}

/**
 * R-10.4. With `forecast`, stops after the surface step (or the battle's end) and doesn't begin
 * the next turn.
 */
function endTurn(ctx: Ctx, forecast: boolean): void {
  const s = ctx.s;
  s.seq++;
  s.turnStart = null;
  stepEv(ctx, 'weather');
  weatherStep(ctx);
  if (checkWin(ctx)) return;

  stepEv(ctx, 'drowned');
  for (const u of actOrder(ctx)) if (s.units.includes(u)) attackUnit(ctx, u);
  if (s.turnLimit > 0 && s.turn >= s.turnLimit) {
    win(ctx, 'survived');
    return;
  }
  if (checkWin(ctx)) return;

  stepEv(ctx, 'surface');
  surfaceStep(ctx);
  if (checkWin(ctx)) return;
  if (forecast) return;

  stepEv(ctx, 'roundEnd');
  for (const u of s.units) {
    // A wright the Choir froze this round keeps its ice for one more round (R-11.7f).
    const holds = u.iceHolds === true;
    if (holds) delete u.iceHolds;
    if (!u.frozen || holds) continue;
    u.frozen = false;
    ctx.ev.push({ type: 'thaw', unit: u.id, at: { x: u.x, y: u.y }, cause: 'roundEnd' });
  }
  s.turn++;
  beginTurn(ctx);
}

// ---------------------------------------------------------------------------------------------
// Wright movement (R-4.2)
// ---------------------------------------------------------------------------------------------

interface WrightDest {
  at: Coord;
  path: Coord[];
}

/** Every legal move destination of a wright, reading order, with its BFS path. */
export function moveDests(ctx: Ctx, w: Unit): WrightDest[] {
  const s = ctx.s;
  const def = defOf(ctx.c, w);
  const W = s.width;
  const n = s.width * s.height;
  const dist = new Int16Array(n).fill(-1);
  const prev = new Int16Array(n).fill(-1);
  const start = w.y * W + w.x;
  dist[start] = 0;
  const queue = [start];
  const out: WrightDest[] = [];
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi]!;
    if (dist[i]! >= def.move) continue;
    const cx = i % W;
    const cy = (i - cx) / W;
    for (const d of DIRS) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (!inBounds(s, nx, ny)) continue;
      const ni = ny * W + nx;
      if (dist[ni]! >= 0) continue;
      const k = tileAt(s, nx, ny).kind;
      if (!(walkableKind(k) || (k === 'chasm' && def.flier))) continue;
      const v = unitAt(s, nx, ny);
      if (v && v.side !== 'wright') continue;
      dist[ni] = dist[i]! + 1;
      prev[ni] = i;
      queue.push(ni);
      if (!v) {
        const path: Coord[] = [];
        for (let j = ni; j !== -1; j = j === start ? -1 : prev[j]!) {
          const jx = j % W;
          path.push({ x: jx, y: (j - jx) / W });
        }
        path.reverse();
        out.push({ at: { x: nx, y: ny }, path });
      }
    }
  }
  return out.sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x);
}

const canMove = (w: Unit): boolean => !w.moved && !w.acted && !w.frozen;
const canAct = (w: Unit): boolean => !w.acted && !w.frozen;

function canUndo(ctx: Ctx, w: Unit): boolean {
  const s = ctx.s;
  if (!w.moved || w.acted || !w.moveFrom) return false;
  if (w.moveSeq <= s.lastAbilitySeq) return false;
  return unitAt(s, w.moveFrom.x, w.moveFrom.y) === null;
}

const canRewind = (s: BattleState): boolean =>
  s.phase === 'player' && s.rewindsLeft > 0 && s.turnStart !== null && s.seq > s.turnStart.seq;

const ABILITY_ORDER: AbilityId[] = ['bolt', 'gust', 'draft', 'rime'];

function wrightOf(ctx: Ctx, action: Action, id: string): Unit {
  const u = unitById(ctx.s, id);
  if (u?.side !== 'wright') throw illegal(action, `no wright ${id} on the board`);
  return u;
}

// ---------------------------------------------------------------------------------------------
// Applying a battle action
// ---------------------------------------------------------------------------------------------

/**
 * Apply one battle action. Returns the new battle state (a private copy) and its events. Throws
 * a RangeError naming the action if it is illegal.
 */
export function applyBattleAction(
  c: Content,
  input: BattleState,
  action: Action,
): { state: BattleState; events: GameEvent[] } {
  const ctx: Ctx = { c, s: cloneBattle(input), ev: [] };
  const s = ctx.s;
  // Every battle action advances seq (rewind sets its own; endTurn counts itself), so the
  // controller's caches keyed by seq never go stale.
  if (action.type !== 'rewind' && action.type !== 'endTurn') s.seq++;
  try {
    switch (action.type) {
      case 'deploy': {
        if (s.phase !== 'deploy') throw illegal(action, 'not in the deploy phase');
        const w = wrightOf(ctx, action, action.unit);
        if (!s.deploy.some((p) => p.x === action.x && p.y === action.y))
          throw illegal(action, 'not a deploy tile');
        if (w.x === action.x && w.y === action.y) throw illegal(action, 'already there');
        const other = unitAt(s, action.x, action.y);
        if (other && other.side !== 'wright') throw illegal(action, 'tile occupied');
        if (other) {
          other.x = w.x;
          other.y = w.y;
        }
        w.x = action.x;
        w.y = action.y;
        ctx.ev.push({ type: 'deploy', unit: w.id, at: { x: w.x, y: w.y } });
        if (other) ctx.ev.push({ type: 'deploy', unit: other.id, at: { x: other.x, y: other.y } });
        break;
      }
      case 'confirmDeploy': {
        if (s.phase !== 'deploy') throw illegal(action, 'not in the deploy phase');
        ctx.ev.push({ type: 'battleStart', mapId: s.mapId, turnLimit: s.turnLimit });
        s.turn = 1;
        beginTurn(ctx);
        break;
      }
      case 'move': {
        if (s.phase !== 'player') throw illegal(action, 'not your turn');
        const w = wrightOf(ctx, action, action.unit);
        if (!canMove(w)) throw illegal(action, 'this wright cannot move now');
        const dest = moveDests(ctx, w).find((d) => d.at.x === action.x && d.at.y === action.y);
        if (!dest) throw illegal(action, 'destination not reachable');
        w.moveFrom = { x: w.x, y: w.y };
        w.moveSeq = s.seq;
        w.moved = true;
        w.x = action.x;
        w.y = action.y;
        ctx.ev.push({ type: 'move', unit: w.id, path: dest.path });
        break;
      }
      case 'undoMove': {
        if (s.phase !== 'player') throw illegal(action, 'not your turn');
        const w = wrightOf(ctx, action, action.unit);
        if (!canUndo(ctx, w)) throw illegal(action, 'this move cannot be undone');
        const from = { x: w.x, y: w.y };
        const to = w.moveFrom!;
        w.x = to.x;
        w.y = to.y;
        w.moved = false;
        w.moveFrom = null;
        w.moveSeq = -1;
        ctx.ev.push({ type: 'undoMove', unit: w.id, from, to: { x: to.x, y: to.y } });
        break;
      }
      case 'ability': {
        if (s.phase !== 'player') throw illegal(action, 'not your turn');
        const w = wrightOf(ctx, action, action.unit);
        if (!canAct(w)) throw illegal(action, 'this wright cannot act now');
        if (!hasAbility(c, w, action.ability)) throw illegal(action, 'not this wright’s ability');
        const t = findTarget(ctx, w, action.ability, action.x, action.y);
        if (!t) throw illegal(action, 'not a legal target');
        s.lastAbilitySeq = s.seq;
        w.acted = true;
        resolveAbility(ctx, w, action.ability, t);
        checkWin(ctx);
        break;
      }
      case 'endTurn': {
        if (s.phase !== 'player') throw illegal(action, 'not your turn');
        endTurn(ctx, false);
        break;
      }
      case 'rewind': {
        if (!canRewind(s)) throw illegal(action, 'nothing to rewind');
        const snap = s.turnStart!;
        const restored = fromSnapshot(snap, snap);
        restored.rewindsLeft = 0;
        restored.seq = s.seq + 1;
        ctx.s = restored;
        ctx.ev.push({ type: 'rewind', rewindsLeft: 0 });
        break;
      }
      default:
        throw illegal(action, 'not a battle action');
    }
  } catch (e) {
    if (!(e instanceof BattleOver)) throw e;
  }
  return { state: ctx.s, events: ctx.ev };
}

/** `forecastTurn` on a battle: endTurn on a copy with Fog-hidden marks removed (R-13.3). */
export function forecastBattle(
  c: Content,
  input: BattleState,
): { state: BattleState; events: GameEvent[] } {
  const ctx: Ctx = { c, s: cloneBattle(input), ev: [] };
  if (ctx.s.phase !== 'player') return { state: ctx.s, events: [] };
  const shown = ctx.s.spawns.filter((m) => !m.hidden);
  ctx.hiddenMarks = ctx.s.spawns.length - shown.length;
  ctx.s.spawns = shown;
  try {
    endTurn(ctx, true);
  } catch (e) {
    if (!(e instanceof BattleOver)) throw e;
  }
  return { state: ctx.s, events: ctx.ev };
}

// ---------------------------------------------------------------------------------------------
// Legal actions (R-13.4)
// ---------------------------------------------------------------------------------------------

export function legalBattleActions(c: Content, s: BattleState): Action[] {
  const ctx: Ctx = { c, s, ev: [] };
  const out: Action[] = [];
  if (s.phase === 'deploy') {
    const tiles = s.deploy.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    for (const id of WRIGHT_IDS) {
      const w = unitById(s, id);
      if (!w) continue;
      for (const p of tiles) {
        if (p.x === w.x && p.y === w.y) continue;
        const o = unitAt(s, p.x, p.y);
        if (o && o.side !== 'wright') continue;
        out.push({ type: 'deploy', unit: id, x: p.x, y: p.y });
      }
    }
    out.push({ type: 'confirmDeploy' });
    return out;
  }
  if (s.phase !== 'player') return out;
  for (const id of WRIGHT_IDS) {
    const w = unitById(s, id);
    if (w?.side !== 'wright') continue;
    if (canMove(w)) {
      for (const d of moveDests(ctx, w)) out.push({ type: 'move', unit: id, x: d.at.x, y: d.at.y });
    }
    if (canAct(w)) {
      for (const ab of ABILITY_ORDER) {
        if (!hasAbility(c, w, ab)) continue;
        for (const t of targetsOf(ctx, w, ab)) {
          out.push({ type: 'ability', unit: id, ability: ab, x: t.x, y: t.y });
        }
      }
    }
    if (canUndo(ctx, w)) out.push({ type: 'undoMove', unit: id });
  }
  if (canRewind(s)) out.push({ type: 'rewind' });
  out.push({ type: 'endTurn' });
  return out;
}

export { blankCard };
