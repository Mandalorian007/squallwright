// A battle: setup (R-10.1), the turn (R-10.2-R-10.4), wright actions (R-4, R-13) and legal actions.

import { ABILITY_ORDER, findTarget, resolveAbility, targetsOf } from './abilities';
import { blankCard, buildDeck, drawCard, weatherStep } from './almanac';
import { noteBonus } from './bonus';
import { DIFFICULTY } from './difficulty';
import { armDive } from './dive';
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

/**
 * roster16 (R-10.1a): a setup's roster as heroes in WRIGHT_IDS order, duplicates and unknown ids
 * dropped. Absent or empty: all three.
 */
export function rosterOf(roster: readonly string[] | undefined): WrightId[] {
  const out = WRIGHT_IDS.filter((id) => roster?.includes(id));
  return out.length > 0 ? out : [...WRIGHT_IDS];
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
    ...(map.starTurn !== undefined ? { starTurn: map.starTurn } : {}),
    ...(map.bonus ? { bonus: { ...map.bonus, count: 0 } } : {}),
    // difficulty20 (R-14.7): the level, and Calm's Easy waves (so every Easy rule follows).
    ...(setup.difficulty && setup.difficulty !== 'squall' ? { difficulty: setup.difficulty } : {}),
    ...(DIFFICULTY[setup.difficulty ?? 'squall']?.easyWaves ? { easy: true } : {}),
    enemyPool: (setup.enemyPool ?? map.enemyPool ?? region?.enemyPool ?? []).map((e) => ({ ...e })),
    turn: 1,
    turnLimit: map.turnLimit,
    phase: 'deploy',
    glass: setup.glass,
    glassMax: setup.glassMax,
    almanac: { deck: buildDeck(deckList, rng.deck), discard: [], current: null, wideNext: false },
    upgrades: setup.upgrades.slice(),
    rewindsLeft: 1,
    turnActions: [],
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
    // Deploy phase. calm16 (R-10.1b, the calm opening): the map's bosses stand from the start
    // (order 1, 2, … in map order); every other starting Drowned is an opening spawn mark on its
    // tile, which rises at the end of turn 1. Wrights on the first deploy tiles.
    for (const m of map.units) {
      const def = c.units[m.def];
      if (!def) throw new RangeError(`map ${map.id}: unknown unit ${m.def}`);
      // pace17 (R-10.1c): a practice Drowned stands from the start too, a target for the calm turn.
      if (def.boss || m.practice) {
        const u = makeDrowned(ctx, def, `d${s.nextUnitNum++}`, m.x, m.y);
        if (m.practice && !def.boss) u.practice = true;
        s.units.push(u);
      } else s.spawns.push({ x: m.x, y: m.y, def: def.id, hidden: false, opening: true });
    }
    // roster16 (R-10.1a): only the heroes in the roster, in WRIGHT_IDS order.
    const roster = rosterOf(setup.roster);
    if (roster.length < WRIGHT_IDS.length) s.roster = roster.slice();
    roster.forEach((id, i) => {
      const p = s.deploy[i];
      if (!p) throw new RangeError(`map ${map.id}: fewer than ${roster.length} deploy tiles`);
      s.units.push(wrightUnit(c, id, p.x, p.y));
    });
    armDive(ctx);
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
  armDive(ctx);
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

/**
 * R-10.2: telegraph, almanac, then the player phase of `s.turn`. `calm` (R-10.1b, the battle's
 * first turn after deploy): nobody telegraphs, so a boss on the board stands still this turn.
 */
function beginTurn(ctx: Ctx, calm = false): void {
  const s = ctx.s;
  stepEv(ctx, 'telegraph');
  if (calm) s.calm = true;
  else for (const u of actOrder(ctx)) if (s.units.includes(u)) telegraphUnit(ctx, u);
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
  s.turnActions = [];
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
  const calm = s.calm === true;
  if (calm) delete s.calm;
  stepEv(ctx, 'weather');
  weatherStep(ctx);
  if (checkWin(ctx)) return;

  // R-10.1b: the calm opening turn has no Drowned step (nothing was telegraphed); the opening
  // marks rise in the surface step below.
  if (!calm) {
    stepEv(ctx, 'drowned');
    for (const u of actOrder(ctx)) if (s.units.includes(u)) attackUnit(ctx, u);
  }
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

// Casual (D-032): one move and one ability per wright per turn, in either order.
const canMove = (w: Unit): boolean => !w.moved && !w.frozen;
const canAct = (w: Unit): boolean => !w.acted && !w.frozen;

/** `undoMove`: the wright's move, if no ability has resolved since and its old tile is free. */
function canUndoMove(ctx: Ctx, w: Unit): boolean {
  const s = ctx.s;
  if (!w.moved || !w.moveFrom) return false;
  if (w.moveSeq <= s.lastAbilitySeq) return false;
  return unitAt(s, w.moveFrom.x, w.moveFrom.y) === null;
}

/**
 * Casual (D-032): is there a player action this turn to take back? True in the player phase once
 * a move, undoMove or ability has been applied since the turn began. `undo` steps back one action;
 * `rewind` (restart turn) goes back to the turn's start. Both are unlimited.
 */
export const canUndoBattle = (s: BattleState): boolean =>
  s.phase === 'player' && s.turnStart !== null && (s.turnActions?.length ?? 0) > 0;

const canRewind = canUndoBattle;

/** Record a player action of this turn for `undo`. */
function record(s: BattleState, action: Action): void {
  if (s.phase === 'player') s.turnActions = [...(s.turnActions ?? []), action];
}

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
  if (action.type !== 'rewind' && action.type !== 'undo' && action.type !== 'endTurn') s.seq++;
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
        beginTurn(ctx, true);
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
        record(s, action);
        // Belt and braces: the shore-clear win is also checked after a move, so a board with no
        // Drowned left (an old save, a future rule) never waits for a kill to end.
        checkWin(ctx);
        break;
      }
      case 'undoMove': {
        if (s.phase !== 'player') throw illegal(action, 'not your turn');
        const w = wrightOf(ctx, action, action.unit);
        if (!canUndoMove(ctx, w)) throw illegal(action, 'this move cannot be undone');
        const from = { x: w.x, y: w.y };
        const to = w.moveFrom!;
        w.x = to.x;
        w.y = to.y;
        w.moved = false;
        w.moveFrom = null;
        w.moveSeq = -1;
        ctx.ev.push({ type: 'undoMove', unit: w.id, from, to: { x: to.x, y: to.y } });
        record(s, action);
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
        record(s, action);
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
        restored.seq = s.seq + 1;
        ctx.s = restored;
        ctx.ev.push({ type: 'rewind', rewindsLeft: restored.rewindsLeft });
        break;
      }
      case 'undo': {
        // Step back one action: the turn's start, then every action but the last, replayed. The
        // rules are deterministic, so this is exactly the state before that action.
        if (!canUndoBattle(s)) throw illegal(action, 'nothing to undo');
        const snap = s.turnStart!;
        const actions = s.turnActions ?? [];
        let restored = fromSnapshot(snap, snap);
        for (let i = 0; i < actions.length - 1; i++) {
          restored = applyBattleAction(c, restored, actions[i]!).state;
        }
        restored.seq = s.seq + 1;
        ctx.s = restored;
        ctx.ev.push({
          type: 'rewind',
          rewindsLeft: restored.rewindsLeft,
          undone: actions[actions.length - 1]!,
        });
        break;
      }
      default:
        throw illegal(action, 'not a battle action');
    }
  } catch (e) {
    if (!(e instanceof BattleOver)) throw e;
  }
  // depth24 (D-087): the bonus goal hears the action's events. An endTurn began the next turn
  // inside it, so its fresh snapshot takes the new progress too (undo must not lose it).
  if (ctx.s.bonus && (action.type === 'ability' || action.type === 'endTurn')) {
    noteBonus(ctx.s, ctx.ev, action.type === 'ability');
    if (action.type === 'endTurn' && ctx.s.turnStart)
      ctx.s.turnStart = { ...ctx.s.turnStart, bonus: { ...ctx.s.bonus } };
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
  ctx.s.spawns = ctx.s.spawns.filter((m) => !m.hidden);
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
    if (canUndoMove(ctx, w)) out.push({ type: 'undoMove', unit: id });
  }
  if (canUndoBattle(s)) out.push({ type: 'undo' });
  if (canRewind(s)) out.push({ type: 'rewind' });
  out.push({ type: 'endTurn' });
  return out;
}

export { blankCard };

// ---------------------------------------------------------------------------------------------
// Auto-deploy (casual, D-032)
// ---------------------------------------------------------------------------------------------

const manhattan = (ax: number, ay: number, bx: number, by: number): number =>
  Math.abs(ax - bx) + Math.abs(ay - by);

/** Distance from a tile to the nearest footprint tile of `u`. */
function distToUnit(u: Pick<Unit, 'x' | 'y' | 'size'>, x: number, y: number): number {
  const dx = Math.max(u.x - x, 0, x - (u.x + u.size - 1));
  const dy = Math.max(u.y - y, 0, y - (u.y + u.size - 1));
  return dx + dy;
}

/**
 * The deploy tiles auto-deploy gives Wren, Osric and Hesper, in that order. Deterministic, and it
 * reads only the state. Each wright in turn takes the best free deploy tile: about three tiles
 * from the nearest Drowned (one walk from acting on it, never next to it), near the houses, not
 * crowding a wright already placed and not covering the same Drowned. Ties go to reading order.
 */
export function autoDeployTiles(s: BattleState): Coord[] {
  // calm16 (R-10.1b): the opening marks stand in for the Drowned that will rise on them.
  const drowned: Pick<Unit, 'id' | 'x' | 'y' | 'size'>[] = [
    ...s.units.filter((u) => u.side === 'drowned'),
    ...s.spawns.map((m, i) => ({ id: `mark${i}`, x: m.x, y: m.y, size: 1 as const })),
  ];
  const houses: Coord[] = [];
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++) if (tileAt(s, x, y).kind === 'house') houses.push({ x, y });
  const tiles = s.deploy
    .filter((p) => {
      const o = unitAt(s, p.x, p.y);
      return !o || o.side === 'wright';
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const nearest = (p: Coord): { d: number; id: string | null } => {
    let d = Number.POSITIVE_INFINITY;
    let id: string | null = null;
    for (const u of drowned) {
      const k = distToUnit(u, p.x, p.y);
      if (k < d) {
        d = k;
        id = u.id;
      }
    }
    return { d, id };
  };
  const placed: { at: Coord; covers: string | null }[] = [];
  // roster16: one tile per hero on the board (fewer in the tutorial's first battles).
  const heroes = s.units.filter((u) => u.side === 'wright').length || WRIGHT_IDS.length;
  for (let n = 0; n < heroes; n++) {
    let best: Coord | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;
    let bestCovers: string | null = null;
    for (const p of tiles) {
      if (placed.some((q) => q.at.x === p.x && q.at.y === p.y)) continue;
      const near = nearest(p);
      let score = 0;
      if (near.id !== null) score -= near.d <= 1 ? 8 : 2 * Math.abs(near.d - 3);
      let house = Number.POSITIVE_INFINITY;
      for (const h of houses) house = Math.min(house, manhattan(h.x, h.y, p.x, p.y));
      if (Number.isFinite(house)) score -= 0.25 * house;
      for (const q of placed) {
        if (manhattan(q.at.x, q.at.y, p.x, p.y) <= 1) score -= 1.5;
        if (near.id !== null && q.covers === near.id) score -= 2;
      }
      if (score > bestScore) {
        best = p;
        bestScore = score;
        bestCovers = near.id;
      }
    }
    if (!best) break;
    placed.push({ at: best, covers: bestCovers });
  }
  return placed.map((q) => q.at);
}

/**
 * The actions that auto-deploy a battle in its deploy phase: the `deploy` swaps that put the
 * wrights on `autoDeployTiles`, then `confirmDeploy`. Empty outside the deploy phase. Apply them
 * in order through `applyAction` to keep the events (battleStart, the first telegraph).
 */
export function autoDeployActions(s: BattleState): Action[] {
  if (s.phase !== 'deploy') return [];
  const targets = autoDeployTiles(s);
  const pos = new Map<string, Coord>();
  for (const id of WRIGHT_IDS) {
    const w = unitById(s, id);
    if (w) pos.set(id, { x: w.x, y: w.y });
  }
  const out: Action[] = [];
  WRIGHT_IDS.filter((id) => pos.has(id)).forEach((id, i) => {
    const t = targets[i];
    const at = pos.get(id);
    if (!t || !at || (at.x === t.x && at.y === t.y)) return;
    // A deploy onto another wright's tile swaps the two (R-10.1).
    for (const [other, p] of pos) {
      if (other !== id && p.x === t.x && p.y === t.y) pos.set(other, { x: at.x, y: at.y });
    }
    pos.set(id, { x: t.x, y: t.y });
    out.push({ type: 'deploy', unit: id, x: t.x, y: t.y });
  });
  out.push({ type: 'confirmDeploy' });
  return out;
}
