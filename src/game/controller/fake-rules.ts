// A small, honest stand-in for the rules API (C2), for controller tests and for lanes that need a
// `RulesApi` before rules-core lands. It is NOT the rules of docs/rules.md: it keeps their shapes
// (GameState, Action, GameEvent, Preview, the canonical legal-action order) and enough behaviour
// to play a whole battle and a short run, but its numbers and its AI are toys. The run keeps the
// real run's flow and mending (R-14.2-R-14.4, D-020/D-022): one region of two battles, the second
// standing in for its boss (a core), a win mends +1 or +2 clean, and the core buys an upgrade or
// "Mend the glass" (+2). With no Bay, spending or skipping the last core wins the run.
//
// What it does keep from the contract, because the controller depends on it:
//   - every function is pure: arguments are never mutated, all randomness comes from the seeded
//     streams in the state (src/rules/rng.ts);
//   - applyAction throws a RangeError on an action not in legalActions;
//   - previewAction is applyAction on a copy, with a summary; forecastTurn is endTurn on a copy,
//     cut after the surface step, with hidden marks removed;
//   - `seq` counts moves, abilities and endTurns only, so undoMove leaves it unchanged and rewind
//     takes it back (a cache keyed by seq alone would serve stale previews: the controller must
//     not rely on it).
//
// Toy rules: wrights have 3 HP and move 3. Wren's Bolt hits any unit 1-4 tiles away in a line for
// 2. Osric's Gust pushes the 3 tiles in a direction one step, farthest first (bumps deal 1, a bump
// into a house costs glass, a chasm kills). Hesper's Rime freezes an adjacent unit (a frozen
// Drowned skips its attack) or ices adjacent water. Drowned walk toward the nearest house or
// wright and telegraph a melee hit on an adjacent one, houses first. Survive the turn limit to win.

import { FIRST_REGION, heroMap, WRIGHT_IDS } from '../../content/registry';
import { createRng, fork, nextFloat, nextInt, pickWeighted, shuffle } from '../../rules/rng';
import type {
  AbilityId,
  Action,
  AlmanacCard,
  ApplyResult,
  BattleSetup,
  BattleSnapshot,
  BattleState,
  Coord,
  Dir,
  GameEvent,
  GameState,
  MapDef,
  Preview,
  RulesApi,
  RunState,
  Tile,
  TileKind,
  Unit,
  UnitDefId,
  UpgradeId,
  WeatherKind,
  WrightId,
} from '../../rules/types';

const WRIGHTS: WrightId[] = [...WRIGHT_IDS];
const ABILITY: Record<WrightId, AbilityId> = heroMap((h) => h.ability);
const DIRS: Dir[] = ['N', 'E', 'S', 'W'];
const STEP: Record<Dir, Coord> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};
const TILE_OF: Record<string, TileKind> = {
  g: 'ground',
  d: 'ground',
  w: 'water',
  i: 'ice',
  c: 'chasm',
  r: 'rock',
  M: 'mountain',
  h: 'house',
};
const DROWNED: Record<string, { hp: number; move: number; damage: number }> = {
  beetle: { hp: 2, move: 3, damage: 1 },
  spitter: { hp: 2, move: 2, damage: 1 },
  shellback: { hp: 3, move: 2, damage: 2 },
};
const drownedDef = (def: UnitDefId) => DROWNED[def] ?? { hp: 2, move: 2, damage: 1 };

/** The fake's one 8x8 map: a river, five houses, a rock and a chasm. */
export const FAKE_MAP: MapDef = {
  id: 'fake-reedwater',
  name: 'Fake Reedwater',
  region: FIRST_REGION,
  kind: 'battle',
  rows: [
    'gggggggg',
    'ggrggggg',
    'gggwwggg',
    'ghgwgchg',
    'gggwgggg',
    'ghgwwghg',
    'ggggwggg',
    'gggghggg',
  ],
  deploy: [
    { x: 2, y: 6 },
    { x: 5, y: 6 },
    { x: 6, y: 4 },
    { x: 0, y: 7 },
    { x: 7, y: 7 },
  ],
  spawnZone: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 4, y: 0 },
    { x: 5, y: 0 },
    { x: 6, y: 0 },
    { x: 7, y: 0 },
    { x: 0, y: 1 },
    { x: 7, y: 1 },
  ],
  units: [
    { def: 'beetle', x: 1, y: 1 },
    { def: 'spitter', x: 6, y: 1 },
  ],
  spawnSchedule: [2, 1, 2, 1, 0],
  turnLimit: 5,
};

/** A fake battle setup for a seed. */
export function fakeSetup(seed: string, glass = 7): BattleSetup {
  return {
    map: FAKE_MAP,
    seed,
    glass,
    glassMax: 7,
    upgrades: [],
    deck: [
      { kind: 'calm', count: 3 },
      { kind: 'rain', count: 3 },
    ],
    enemyPool: [
      { def: 'beetle', weight: 3 },
      { def: 'spitter', weight: 2 },
      { def: 'shellback', weight: 1 },
    ],
  };
}

const FAKE_RUN_BATTLES = 2;
const FAKE_UPGRADES: UpgradeId[] = [
  'arc',
  'crosswind',
  'glacier',
  'grounded',
  'headwind',
  'splinter',
];
/** Mending as the real rules (R-14.2, R-14.3a): a win 1, a clean win 2, "Mend the glass" 2. */
export const FAKE_MEND_WIN = 1;
export const FAKE_MEND_CLEAN = 2;
export const FAKE_MEND_CORE = 2;

const openUpgrades = (run: RunState): UpgradeId[] =>
  FAKE_UPGRADES.filter((u) => !run.upgrades.includes(u));
const canSpendCore = (run: RunState): boolean =>
  run.cores > 0 && (openUpgrades(run).length > 0 || run.glass < run.glassMax);

/** Restore up to `marks` glass, capped; emits `glassRestored` only when the glass changes. */
function mend(run: RunState, marks: number, ev: GameEvent[]): void {
  if (run.glass >= run.glassMax || marks <= 0) return;
  const before = run.glass;
  run.glass = Math.min(run.glassMax, run.glass + marks);
  ev.push({ type: 'glassRestored', glassBefore: before, glassAfter: run.glass });
}

// -------------------------------------------------------------------------------------------------
// Helpers on a mutable working copy (always a clone the caller owns).

const at = (b: BattleState, x: number, y: number): Tile | null =>
  x >= 0 && y >= 0 && x < b.width && y < b.height ? (b.tiles[y * b.width + x] ?? null) : null;
const unitAt = (b: BattleState, x: number, y: number): Unit | undefined =>
  b.units.find((u) => u.x === x && u.y === y);
const standable = (k: TileKind) => k === 'ground' || k === 'water' || k === 'ice';
const wrightsOf = (b: BattleState) => b.units.filter((u) => u.side === 'wright');
const drownedOf = (b: BattleState) =>
  b.units.filter((u) => u.side === 'drowned').sort((p, q) => p.order - q.order);
const c = (x: number, y: number): Coord => ({ x, y });

function snapshot(b: BattleState): BattleSnapshot {
  const { turnStart: _drop, ...rest } = b;
  return structuredClone(rest);
}

/** BFS from (sx, sy) over standable tiles not blocked by `blocks`, up to `range` steps. */
function reach(
  b: BattleState,
  sx: number,
  sy: number,
  range: number,
  blocks: (u: Unit) => boolean,
): Map<number, Coord[]> {
  const paths = new Map<number, Coord[]>([[sy * b.width + sx, [c(sx, sy)]]]);
  let frontier: Coord[] = [c(sx, sy)];
  for (let step = 0; step < range; step++) {
    const next: Coord[] = [];
    for (const p of frontier) {
      for (const d of DIRS) {
        const nx = p.x + STEP[d].x;
        const ny = p.y + STEP[d].y;
        const t = at(b, nx, ny);
        const key = ny * b.width + nx;
        if (!t || !standable(t.kind) || paths.has(key)) continue;
        const u = unitAt(b, nx, ny);
        if (u && blocks(u)) continue;
        paths.set(key, [...(paths.get(p.y * b.width + p.x) ?? []), c(nx, ny)]);
        next.push(c(nx, ny));
      }
    }
    frontier = next;
  }
  return paths;
}

function summaryOf(events: GameEvent[]): Preview['summary'] {
  const s = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
  for (const e of events) {
    if (e.type === 'houseHit') s.housesHit++;
    else if (e.type === 'death' && e.side === 'drowned') s.kills++;
    else if (e.type === 'wrightDown') s.wrightsDown++;
    else if (e.type === 'damage' && WRIGHTS.includes(e.unit as WrightId)) {
      s.wrightDamage += e.hpBefore - e.hpAfter;
    }
  }
  return s;
}

/** Thrown inside a resolution when the battle ends: nothing after it resolves (R-10.5). */
class BattleOver extends Error {}

function makeApi(): RulesApi {
  function newBattle(setup: BattleSetup): BattleState {
    const map = setup.map;
    const height = map.rows.length;
    const width = map.rows[0]?.length ?? 0;
    const tiles: Tile[] = [];
    for (const row of map.rows) {
      for (const ch of row)
        tiles.push({ kind: TILE_OF[ch] ?? 'ground', wet: ch === 'd' ? 2 : 0, hits: 0 });
    }
    const root = createRng(setup.seed);
    const units: Unit[] = [];
    WRIGHTS.forEach((id, i) => {
      const p = map.deploy[i] ?? c(i, height - 1);
      units.push(newUnit(id, id, 'wright', p.x, p.y, 3, 0));
    });
    let order = 1;
    map.units.forEach((m, i) => {
      units.push(newUnit(`d${i + 1}`, m.def, 'drowned', m.x, m.y, drownedDef(m.def).hp, order++));
    });
    const deckSpec = setup.deck ?? [{ kind: 'calm', count: 4 }];
    const deck: WeatherKind[] = [];
    for (const d of deckSpec) for (let i = 0; i < d.count; i++) deck.push(d.kind);
    const deckRng = fork(root, 'deck');
    shuffle(deckRng, deck);
    return {
      mapId: map.id,
      regionId: map.region,
      kind: map.kind,
      width,
      height,
      tiles,
      units,
      deploy: map.deploy.map((p) => c(p.x, p.y)),
      spawnZone: map.spawnZone.map((p) => c(p.x, p.y)),
      spawns: [],
      spawnSchedule: [...map.spawnSchedule],
      enemyPool: (setup.enemyPool ?? [{ def: 'beetle', weight: 1 }]).map((e) => ({ ...e })),
      turn: 0,
      turnLimit: map.turnLimit,
      phase: 'deploy',
      glass: setup.glass,
      glassMax: setup.glassMax,
      almanac: { deck, discard: [], current: null, wideNext: false },
      upgrades: [...setup.upgrades],
      rewindsLeft: 1,
      turnStart: null,
      seq: 0,
      lastAbilitySeq: -1,
      nextOrder: order,
      nextUnitNum: map.units.length + 1,
      rng: {
        ai: fork(root, 'ai'),
        weather: fork(root, 'weather'),
        deck: deckRng,
        spawn: fork(root, 'spawn'),
      },
      stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
      result: null,
    };
  }

  function newUnit(
    id: string,
    def: UnitDefId,
    side: 'wright' | 'drowned',
    x: number,
    y: number,
    hp: number,
    order: number,
  ): Unit {
    return {
      id,
      def,
      side,
      x,
      y,
      size: 1,
      hp,
      maxHp: hp,
      frozen: false,
      mired: false,
      charge: 0,
      order,
      moved: false,
      acted: false,
      moveFrom: null,
      moveSeq: -1,
      intent: null,
      phase: 1,
    };
  }

  // --- resolution helpers (mutate the working battle, push events) ------------------------------

  function lose(b: BattleState, ev: GameEvent[], reason: 'glassEmpty' | 'wrightsDown'): never {
    b.phase = 'lost';
    b.result = { outcome: 'lost', reason };
    b.turnStart = null;
    ev.push({ type: 'battleLost', reason });
    throw new BattleOver();
  }

  function houseHit(b: BattleState, ev: GameEvent[], p: Coord, cause: 'bump' | 'attack') {
    const t = at(b, p.x, p.y);
    if (t) t.hits++;
    const before = b.glass;
    b.glass = Math.max(0, b.glass - 1);
    b.stats.housesHit++;
    ev.push({ type: 'houseHit', at: c(p.x, p.y), cause, glassBefore: before, glassAfter: b.glass });
    if (b.glass <= 0) lose(b, ev, 'glassEmpty');
  }

  function kill(b: BattleState, ev: GameEvent[], u: Unit) {
    b.units = b.units.filter((v) => v.id !== u.id);
    ev.push({ type: 'death', unit: u.id, at: c(u.x, u.y), side: u.side, def: u.def });
    if (u.side === 'drowned') b.stats.kills++;
    else {
      b.stats.wrightsDown++;
      ev.push({ type: 'wrightDown', unit: u.id });
      if (wrightsOf(b).length === 0) lose(b, ev, 'wrightsDown');
    }
  }

  function damage(
    b: BattleState,
    ev: GameEvent[],
    u: Unit,
    amount: number,
    source: 'bolt' | 'bump' | 'attack' | 'spawnBlock',
  ) {
    const before = u.hp;
    u.hp = Math.max(0, u.hp - amount);
    if (u.side === 'wright') b.stats.wrightDamage += before - u.hp;
    ev.push({
      type: 'damage',
      unit: u.id,
      at: c(u.x, u.y),
      source,
      base: amount,
      amount,
      hpBefore: before,
      hpAfter: u.hp,
      mods: [],
    });
    if (u.hp <= 0) kill(b, ev, u);
  }

  function push(b: BattleState, ev: GameEvent[], u: Unit, d: Dir) {
    const nx = u.x + STEP[d].x;
    const ny = u.y + STEP[d].y;
    const t = at(b, nx, ny);
    if (u.frozen) {
      ev.push({ type: 'pushResisted', unit: u.id, at: c(u.x, u.y), dir: d, reason: 'frozen' });
      return;
    }
    if (!t) {
      ev.push({ type: 'pushEdge', unit: u.id, at: c(u.x, u.y), dir: d });
      return;
    }
    const other = unitAt(b, nx, ny);
    if (other) {
      ev.push({
        type: 'bump',
        unit: u.id,
        at: c(u.x, u.y),
        dir: d,
        into: { kind: 'unit', unit: other.id, at: c(nx, ny) },
      });
      damage(b, ev, u, 1, 'bump');
      damage(b, ev, other, 1, 'bump');
      return;
    }
    if (t.kind === 'rock' || t.kind === 'mountain' || t.kind === 'house') {
      ev.push({
        type: 'bump',
        unit: u.id,
        at: c(u.x, u.y),
        dir: d,
        into: { kind: 'tile', tile: t.kind, at: c(nx, ny) },
      });
      if (t.kind === 'house') houseHit(b, ev, c(nx, ny), 'bump');
      damage(b, ev, u, 1, 'bump');
      return;
    }
    const from = c(u.x, u.y);
    u.x = nx;
    u.y = ny;
    ev.push({ type: 'push', unit: u.id, from, to: c(nx, ny), dir: d, cause: 'gust' });
    if (t.kind === 'chasm') {
      ev.push({ type: 'fall', unit: u.id, at: c(nx, ny) });
      kill(b, ev, u);
    }
  }

  // --- turn flow -----------------------------------------------------------------------------------

  function telegraph(b: BattleState, ev: GameEvent[]) {
    ev.push({ type: 'step', step: 'telegraph', turn: b.turn });
    const houses: Coord[] = [];
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) if (at(b, x, y)?.kind === 'house') houses.push(c(x, y));
    }
    for (const u of drownedOf(b)) {
      const def = drownedDef(u.def);
      const paths = reach(b, u.x, u.y, def.move, () => true);
      const target = (p: Coord): number => {
        for (const d of DIRS)
          if (at(b, p.x + STEP[d].x, p.y + STEP[d].y)?.kind === 'house') return 0;
        for (const d of DIRS) {
          const w = unitAt(b, p.x + STEP[d].x, p.y + STEP[d].y);
          if (w && w.side === 'wright') return 1;
        }
        let best = 99;
        for (const h of houses) best = Math.min(best, Math.abs(h.x - p.x) + Math.abs(h.y - p.y));
        return best + 2;
      };
      let bestScore = Number.POSITIVE_INFINITY;
      let best: Coord[] = [];
      for (const path of paths.values()) {
        const end = path[path.length - 1] as Coord;
        if ((end.x !== u.x || end.y !== u.y) && unitAt(b, end.x, end.y)) continue;
        const sc = target(end) + nextFloat(b.rng.ai) * 0.5;
        if (sc < bestScore) {
          bestScore = sc;
          best = path;
        }
      }
      const end = best[best.length - 1];
      if (end && (end.x !== u.x || end.y !== u.y)) {
        u.x = end.x;
        u.y = end.y;
        ev.push({ type: 'enemyMove', unit: u.id, path: best.map((p) => c(p.x, p.y)) });
      }
      let intent: Unit['intent'] = null;
      for (const d of DIRS) {
        if (at(b, u.x + STEP[d].x, u.y + STEP[d].y)?.kind === 'house') {
          intent = { kind: 'melee', dx: STEP[d].x, dy: STEP[d].y, damage: def.damage };
          break;
        }
      }
      if (!intent) {
        for (const d of DIRS) {
          const w = unitAt(b, u.x + STEP[d].x, u.y + STEP[d].y);
          if (w && w.side === 'wright') {
            intent = { kind: 'melee', dx: STEP[d].x, dy: STEP[d].y, damage: def.damage };
            break;
          }
        }
      }
      u.intent = intent;
      ev.push({ type: 'intent', unit: u.id, intent });
    }
    b.spawns = [];
    if (b.turnLimit === 0 || b.turn < b.turnLimit) {
      const n = b.spawnSchedule[b.turn - 1] ?? 1;
      const free = b.spawnZone.filter((p) => !unitAt(b, p.x, p.y));
      for (let i = 0; i < n && free.length > 0; i++) {
        const p = free.splice(nextInt(b.rng.spawn, 0, free.length - 1), 1)[0] as Coord;
        const def = pickWeighted(
          b.rng.spawn,
          b.enemyPool.map((e) => ({ item: e.def, weight: e.weight })),
        );
        b.spawns.push({ x: p.x, y: p.y, def, hidden: false });
      }
      ev.push({ type: 'spawnMarked', marks: b.spawns.map((m) => ({ ...m })) });
    }
  }

  function drawCard(b: BattleState, ev: GameEvent[]) {
    ev.push({ type: 'step', step: 'almanac', turn: b.turn });
    const a = b.almanac;
    let reshuffled = false;
    if (a.deck.length === 0) {
      a.deck = shuffle(b.rng.deck, a.discard);
      a.discard = [];
      reshuffled = true;
    }
    const kind = a.deck.shift() ?? 'calm';
    const card: AlmanacCard = {
      kind,
      wide: a.wideNext,
      axis: kind === 'calm' ? null : 'row',
      bands: kind === 'calm' ? [] : [nextInt(b.rng.weather, 0, b.height - 1)],
      dir: null,
      marks: [],
      hide: 0,
    };
    a.wideNext = false;
    a.current = card;
    ev.push({ type: 'almanacDraw', card: structuredClone(card), reshuffled });
  }

  function beginTurn(b: BattleState, ev: GameEvent[], turn: number) {
    b.turn = turn;
    telegraph(b, ev);
    drawCard(b, ev);
    ev.push({ type: 'step', step: 'player', turn });
    b.phase = 'player';
    for (const u of wrightsOf(b)) {
      u.moved = false;
      u.acted = false;
      u.moveFrom = null;
      u.moveSeq = -1;
    }
    b.lastAbilitySeq = -1;
    b.turnStart = snapshot(b);
  }

  function endTurn(b: BattleState, ev: GameEvent[], stopAfterSurface: boolean) {
    b.seq++;
    b.turnStart = null;
    ev.push({ type: 'step', step: 'weather', turn: b.turn });
    const dried: Coord[] = [];
    b.tiles.forEach((t, i) => {
      if (t.wet > 0 && --t.wet === 0) dried.push(c(i % b.width, Math.floor(i / b.width)));
    });
    if (dried.length) ev.push({ type: 'dry', tiles: dried });
    const card = b.almanac.current;
    if (card) {
      ev.push({ type: 'weather', card: structuredClone(card) });
      if (card.kind === 'rain') {
        const wet: Coord[] = [];
        for (const y of card.bands) {
          for (let x = 0; x < b.width; x++) {
            const t = at(b, x, y);
            if (t?.kind === 'ground') {
              t.wet = 2;
              wet.push(c(x, y));
            }
          }
        }
        if (wet.length) ev.push({ type: 'wet', tiles: wet, turns: 2 });
      }
      if (card.kind === 'calm') {
        b.almanac.wideNext = true;
        ev.push({ type: 'calm', wideNext: true });
      }
      b.almanac.discard.push(card.kind);
      b.almanac.current = null;
    }
    ev.push({ type: 'step', step: 'drowned', turn: b.turn });
    for (const u of drownedOf(b)) {
      if (!b.units.includes(u) || !u.intent) continue;
      if (u.frozen) {
        ev.push({ type: 'attackSkipped', unit: u.id, reason: 'frozen' });
        continue;
      }
      if (u.intent.kind !== 'melee') continue;
      const tx = u.x + u.intent.dx;
      const ty = u.y + u.intent.dy;
      ev.push({
        type: 'attack',
        unit: u.id,
        intent: structuredClone(u.intent),
        tiles: [c(tx, ty)],
      });
      if (at(b, tx, ty)?.kind === 'house') houseHit(b, ev, c(tx, ty), 'attack');
      else {
        const v = unitAt(b, tx, ty);
        if (v) damage(b, ev, v, u.intent.damage, 'attack');
      }
    }
    if (b.turnLimit > 0 && b.turn >= b.turnLimit) {
      b.phase = 'won';
      b.result = { outcome: 'won', reason: 'survived' };
      ev.push({ type: 'battleWon', reason: 'survived' });
      return;
    }
    ev.push({ type: 'step', step: 'surface', turn: b.turn });
    for (const m of b.spawns) {
      const v = unitAt(b, m.x, m.y);
      if (v) {
        ev.push({ type: 'spawnBlocked', at: c(m.x, m.y), by: v.id });
        damage(b, ev, v, 1, 'spawnBlock');
        continue;
      }
      const id = `d${b.nextUnitNum++}`;
      b.units.push(newUnit(id, m.def, 'drowned', m.x, m.y, drownedDef(m.def).hp, b.nextOrder++));
      ev.push({ type: 'surface', unit: id, def: m.def, at: c(m.x, m.y) });
    }
    b.spawns = [];
    if (stopAfterSurface) return;
    ev.push({ type: 'step', step: 'roundEnd', turn: b.turn });
    for (const u of b.units) {
      if (u.frozen) {
        u.frozen = false;
        ev.push({ type: 'thaw', unit: u.id, at: c(u.x, u.y), cause: 'roundEnd' });
      }
    }
    beginTurn(b, ev, b.turn + 1);
  }

  // --- legal actions ---------------------------------------------------------------------------

  function abilityTargets(b: BattleState, u: Unit): Action[] {
    const out: Action[] = [];
    const ability = ABILITY[u.id as WrightId];
    if (!ability) return out;
    if (ability === 'bolt') {
      for (let y = 0; y < b.height; y++) {
        for (let x = 0; x < b.width; x++) {
          const dist = Math.abs(x - u.x) + Math.abs(y - u.y);
          if ((x !== u.x && y !== u.y) || dist < 1 || dist > 4) continue;
          const k = at(b, x, y)?.kind;
          if (k === 'house' || k === 'rock' || k === 'mountain') continue;
          out.push({ type: 'ability', unit: u.id, ability, x, y });
        }
      }
      return out;
    }
    for (const d of DIRS) {
      const x = u.x + STEP[d].x;
      const y = u.y + STEP[d].y;
      const t = at(b, x, y);
      if (!t) continue;
      if (ability === 'rime') {
        const v = unitAt(b, x, y);
        if (!(v ? !v.frozen : t.kind === 'water')) continue;
      }
      out.push({ type: 'ability', unit: u.id, ability, x, y });
    }
    return out;
  }

  function legalActions(state: GameState): Action[] {
    const b = state.battle;
    const out: Action[] = [];
    if (b && b.phase === 'deploy') {
      for (const id of WRIGHTS) {
        for (const p of b.deploy) {
          if (!unitAt(b, p.x, p.y)) out.push({ type: 'deploy', unit: id, x: p.x, y: p.y });
        }
      }
      out.push({ type: 'confirmDeploy' });
      return out;
    }
    if (b && b.phase === 'player') {
      for (const id of WRIGHTS) {
        const u = b.units.find((v) => v.id === id);
        if (!u || u.frozen) continue;
        if (!u.moved && !u.acted) {
          const paths = reach(b, u.x, u.y, 3, (v) => v.side === 'drowned');
          const dests = [...paths.values()]
            .map((p) => p[p.length - 1] as Coord)
            .filter((p) => (p.x !== u.x || p.y !== u.y) && !unitAt(b, p.x, p.y))
            .sort((p, q) => p.y - q.y || p.x - q.x);
          for (const p of dests) out.push({ type: 'move', unit: id, x: p.x, y: p.y });
        }
        if (!u.acted) out.push(...abilityTargets(b, u));
        if (
          u.moved &&
          !u.acted &&
          u.moveFrom &&
          u.moveSeq > b.lastAbilitySeq &&
          !unitAt(b, u.moveFrom.x, u.moveFrom.y)
        ) {
          out.push({ type: 'undoMove', unit: id });
        }
      }
      const ts = b.turnStart;
      // Something happened since the turn started: every move and ability bumps seq.
      if (b.rewindsLeft > 0 && ts && b.seq > ts.seq) {
        out.push({ type: 'rewind' });
      }
      out.push({ type: 'endTurn' });
      return out;
    }
    const run = state.run;
    if (!run) return out;
    // The real run's shape (R-14.4): chooseRegion and continue start battles (startBattle is never
    // legal); the core screen offers the open upgrades, then mendGlass below the max, then skip.
    if (run.stage === 'chooseRegion') out.push({ type: 'chooseRegion', region: FIRST_REGION });
    if (run.stage === 'reward') out.push({ type: 'continue' });
    if (run.stage === 'upgrade' && run.cores > 0) {
      for (const u of openUpgrades(run)) out.push({ type: 'pickUpgrade', upgrade: u });
      if (run.glass < run.glassMax) out.push({ type: 'mendGlass' });
      out.push({ type: 'skipUpgrade' });
    }
    return out;
  }

  // --- apply -------------------------------------------------------------------------------------

  function applyAction(state: GameState, action: Action): ApplyResult {
    const key = JSON.stringify(action);
    if (!legalActions(state).some((a) => JSON.stringify(a) === key)) {
      throw new RangeError(`illegal action ${key}`);
    }
    const s = structuredClone(state);
    const ev: GameEvent[] = [];
    const b = s.battle;
    try {
      if (b && b.phase !== 'won' && b.phase !== 'lost') applyBattle(b, ev, action);
      else applyRun(s, ev, action);
    } catch (e) {
      if (!(e instanceof BattleOver)) throw e;
    }
    const wasLive = state.battle?.phase === 'deploy' || state.battle?.phase === 'player';
    if (b && s.run && wasLive && (b.phase === 'won' || b.phase === 'lost')) settle(s.run, b, ev);
    return { state: s, events: ev };
  }

  function applyBattle(b: BattleState, ev: GameEvent[], a: Action) {
    switch (a.type) {
      case 'deploy': {
        const u = b.units.find((v) => v.id === a.unit) as Unit;
        u.x = a.x;
        u.y = a.y;
        ev.push({ type: 'deploy', unit: u.id, at: c(a.x, a.y) });
        return;
      }
      case 'confirmDeploy':
        ev.push({ type: 'battleStart', mapId: b.mapId, turnLimit: b.turnLimit });
        beginTurn(b, ev, 1);
        return;
      case 'move': {
        const u = b.units.find((v) => v.id === a.unit) as Unit;
        const path =
          reach(b, u.x, u.y, 3, (v) => v.side === 'drowned').get(a.y * b.width + a.x) ?? [];
        u.moveFrom = c(u.x, u.y);
        u.moveSeq = b.seq;
        u.moved = true;
        u.x = a.x;
        u.y = a.y;
        b.seq++;
        ev.push({ type: 'move', unit: u.id, path });
        return;
      }
      case 'undoMove': {
        const u = b.units.find((v) => v.id === a.unit) as Unit;
        const from = u.moveFrom as Coord;
        ev.push({ type: 'undoMove', unit: u.id, from: c(u.x, u.y), to: c(from.x, from.y) });
        u.x = from.x;
        u.y = from.y;
        u.moved = false;
        u.moveFrom = null;
        u.moveSeq = -1;
        return;
      }
      case 'ability': {
        const u = b.units.find((v) => v.id === a.unit) as Unit;
        const dx = Math.sign(a.x - u.x);
        const dy = Math.sign(a.y - u.y);
        const dir = DIRS.find((d) => STEP[d].x === dx && STEP[d].y === dy) as Dir;
        u.acted = true;
        b.lastAbilitySeq = b.seq;
        b.seq++;
        ev.push({ type: 'cast', unit: u.id, ability: a.ability, target: c(a.x, a.y), dir });
        if (a.ability === 'bolt') {
          ev.push({ type: 'strike', at: c(a.x, a.y), source: 'bolt', from: c(u.x, u.y) });
          const v = unitAt(b, a.x, a.y);
          if (v) damage(b, ev, v, 2, 'bolt');
        } else if (a.ability === 'gust') {
          for (let k = 3; k >= 1; k--) {
            const v = unitAt(b, u.x + dx * k, u.y + dy * k);
            if (v && b.units.includes(v)) push(b, ev, v, dir);
          }
        } else {
          const v = unitAt(b, a.x, a.y);
          if (v) {
            v.frozen = true;
            ev.push({ type: 'freeze', unit: v.id, at: c(v.x, v.y), cause: 'rime' });
          } else {
            const t = at(b, a.x, a.y) as Tile;
            t.kind = 'ice';
            ev.push({ type: 'tile', at: c(a.x, a.y), from: 'water', to: 'ice', cause: 'rime' });
          }
        }
        return;
      }
      case 'rewind': {
        const snap = b.turnStart as BattleSnapshot;
        const left = b.rewindsLeft - 1;
        Object.assign(b, structuredClone(snap), { rewindsLeft: left, turnStart: snap });
        ev.push({ type: 'rewind', rewindsLeft: left });
        return;
      }
      case 'endTurn':
        endTurn(b, ev, false);
        return;
      default:
        throw new RangeError(`illegal action ${JSON.stringify(a)}`);
    }
  }

  /** Fold a finished battle into the run, as the real `settleBattle` does (R-14.2, D-020). */
  function settle(run: RunState, b: BattleState, ev: GameEvent[]) {
    run.glass = b.glass;
    run.totals.kills += b.stats.kills;
    run.totals.housesHit += b.stats.housesHit;
    run.totals.wrightDamage += b.stats.wrightDamage;
    run.totals.wrightsDown += b.stats.wrightsDown;
    if (b.phase === 'lost') {
      run.stage = 'lost';
      return;
    }
    run.totals.battlesWon++;
    // A win mends 1 mark, a clean win (no house hit) 2, never above the max.
    mend(run, b.stats.housesHit === 0 ? FAKE_MEND_CLEAN : FAKE_MEND_WIN, ev);
    if (run.battleIndex >= FAKE_RUN_BATTLES - 1) {
      // The fake region's last battle stands in for its boss: it drops a core and a page.
      run.cores++;
      ev.push({ type: 'coreGained', cores: run.cores });
      const region = run.region ?? FIRST_REGION;
      run.pages.push(region);
      run.regionsDone.push(region);
    }
    run.stage = 'reward';
  }

  function startBattle(s: GameState, run: RunState) {
    run.stage = 'battle';
    s.battle = newBattle(
      fakeSetup(`${run.seed}/battle/${run.region}/${run.battleIndex}`, run.glass),
    );
    s.battle.upgrades = [...run.upgrades];
  }

  /** After a core is spent or skipped: the fake has one region and no Bay, so the run is won. */
  function afterCore(s: GameState, run: RunState) {
    if (canSpendCore(run)) return;
    run.stage = 'won';
    s.battle = null;
  }

  function applyRun(s: GameState, ev: GameEvent[], a: Action) {
    const run = s.run;
    if (!run) throw new RangeError(`illegal action ${JSON.stringify(a)}`);
    switch (a.type) {
      case 'chooseRegion':
        run.region = a.region;
        run.battleIndex = 0;
        startBattle(s, run);
        return;
      case 'continue':
        if (run.battleIndex < FAKE_RUN_BATTLES - 1) {
          run.battleIndex++;
          startBattle(s, run);
        } else if (canSpendCore(run)) {
          run.stage = 'upgrade';
          s.battle = null;
        } else {
          run.stage = 'won';
          s.battle = null;
        }
        return;
      case 'pickUpgrade':
        run.upgrades.push(a.upgrade);
        run.cores--;
        ev.push({ type: 'upgradePicked', upgrade: a.upgrade });
        afterCore(s, run);
        return;
      case 'mendGlass':
        run.cores--;
        mend(run, FAKE_MEND_CORE, ev);
        afterCore(s, run);
        return;
      case 'skipUpgrade':
        run.stage = 'won';
        s.battle = null;
        return;
      default:
        throw new RangeError(`illegal action ${JSON.stringify(a)}`);
    }
  }

  return {
    newRun({ seed, mode, date }) {
      return {
        version: 1,
        battle: null,
        run: {
          seed,
          mode,
          date,
          glass: 7,
          glassMax: 7,
          stage: 'chooseRegion',
          regionsDone: [],
          region: null,
          battleIndex: 0,
          regionMaps: { reedwater: [FAKE_MAP.id] },
          upgrades: [],
          cores: 0,
          pages: [],
          totals: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0, battlesWon: 0 },
        },
      };
    },
    newBattle,
    applyAction,
    previewAction(state, action) {
      const r = applyAction(state, action);
      return { ...r, summary: summaryOf(r.events) };
    },
    forecastTurn(state) {
      const s = structuredClone(state);
      const b = s.battle;
      if (b?.phase !== 'player') throw new RangeError('forecastTurn outside the player phase');
      b.spawns = b.spawns.filter((m) => !m.hidden);
      const ev: GameEvent[] = [];
      try {
        endTurn(b, ev, true);
      } catch (e) {
        if (!(e instanceof BattleOver)) throw e;
      }
      return { state: s, events: ev, summary: summaryOf(ev) };
    },
    legalActions,
  };
}

/** A fake `RulesApi` (see the file comment). Content is ignored: the fake has its own toy table. */
export function createFakeRules(): RulesApi {
  return makeApi();
}

/** A fresh standalone battle on the fake rules, as a GameState. */
export function fakeBattleState(rules: RulesApi, seed: string): GameState {
  return { version: 1, run: null, battle: rules.newBattle(fakeSetup(seed)) };
}
