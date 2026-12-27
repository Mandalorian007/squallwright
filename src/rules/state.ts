// Battle-state helpers shared by every rules module: the resolution context, cloning, tile and
// unit lookups, conduction (R-2.2) and the battle's end (R-10.5, R-12).

import { battleDifficulty } from './difficulty';
import type {
  AbilityId,
  BattleSnapshot,
  BattleState,
  Content,
  Coord,
  GameEvent,
  GameState,
  Tile,
  Unit,
  UnitDef,
  UpgradeId,
  WrightId,
} from './types';
import { WRIGHT_IDS } from './types';

/** Everything one resolution needs. `s` is a private clone: mutate freely. */
export interface Ctx {
  c: Content;
  s: BattleState;
  ev: GameEvent[];
}

/**
 * Thrown when the battle ends mid-resolution (a loss, R-10.5). The battle state is already final
 * and the end event emitted; the caller catches it and returns what happened so far.
 */
export class BattleOver {
  readonly battleOver = true;
}

export { WRIGHT_IDS };

export function isWrightId(id: string): id is WrightId {
  return (WRIGHT_IDS as readonly string[]).includes(id);
}

// ---------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------

export function illegal(action: unknown, why: string): RangeError {
  return new RangeError(`illegal action ${JSON.stringify(action)}: ${why}`);
}

// ---------------------------------------------------------------------------------------------
// Cloning. Plain data only; arrays that are never mutated after a battle starts are shared.
// ---------------------------------------------------------------------------------------------

export function cloneUnit(u: Unit): Unit {
  return {
    ...u,
    moveFrom: u.moveFrom ? { x: u.moveFrom.x, y: u.moveFrom.y } : null,
    intent: u.intent ? { ...u.intent } : null,
  };
}

function cloneCore(s: BattleSnapshot): BattleSnapshot {
  const tiles = new Array<Tile>(s.tiles.length);
  for (let i = 0; i < s.tiles.length; i++) {
    const t = s.tiles[i]!;
    tiles[i] = { kind: t.kind, wet: t.wet, hits: t.hits };
  }
  return {
    mapId: s.mapId,
    regionId: s.regionId,
    kind: s.kind,
    width: s.width,
    height: s.height,
    tiles,
    units: s.units.map(cloneUnit),
    deploy: s.deploy,
    spawnZone: s.spawnZone,
    spawns: s.spawns.map((m) => ({ ...m })),
    spawnSchedule: s.spawnSchedule,
    ...(s.spawnCycle ? { spawnCycle: s.spawnCycle } : {}),
    ...(s.spawnCap !== undefined ? { spawnCap: s.spawnCap } : {}),
    // battles13's Easy and quick-star turn survive every action and snapshot (bosses14 fix).
    ...(s.easy ? { easy: true } : {}),
    ...(s.difficulty ? { difficulty: s.difficulty } : {}),
    ...(s.starTurn !== undefined ? { starTurn: s.starTurn } : {}),
    ...(s.bonus ? { bonus: { ...s.bonus } } : {}),
    ...(s.dive ? { dive: { ...s.dive } } : {}),
    ...(s.roster ? { roster: s.roster.slice() } : {}),
    enemyPool: s.enemyPool,
    turn: s.turn,
    turnLimit: s.turnLimit,
    phase: s.phase,
    glass: s.glass,
    glassMax: s.glassMax,
    almanac: {
      deck: s.almanac.deck.slice(),
      discard: s.almanac.discard.slice(),
      current: s.almanac.current,
      wideNext: s.almanac.wideNext,
    },
    upgrades: s.upgrades,
    rewindsLeft: s.rewindsLeft,
    // Never mutated in place: a new array is made when an action is recorded.
    turnActions: s.turnActions ?? [],
    seq: s.seq,
    lastAbilitySeq: s.lastAbilitySeq,
    nextOrder: s.nextOrder,
    nextUnitNum: s.nextUnitNum,
    rng: {
      ai: { ...s.rng.ai },
      weather: { ...s.rng.weather },
      deck: { ...s.rng.deck },
      spawn: { ...s.rng.spawn },
    },
    stats: { ...s.stats },
    result: s.result,
  };
}

/**
 * A private copy to resolve on. The Stillwater snapshot is shared, not copied: it is never
 * mutated (rewind clones it again before use).
 */
export function cloneBattle(s: BattleState): BattleState {
  return { ...cloneCore(s), turnStart: s.turnStart, ...calmOf(s) };
}

/**
 * calm16 (R-10.1b): the calm flag goes last, after `turnStart`, as on a live state (`beginTurn`
 * sets it on a state that already has `turnStart`), so a state and its undo or rewind copy
 * serialise to the same JSON.
 */
const calmOf = (s: BattleSnapshot): { calm?: true } => (s.calm ? { calm: true } : {});

/** The Stillwater snapshot of a state (R-13.2): a deep copy without its own snapshot. */
export function snapshotOf(s: BattleState): BattleSnapshot {
  return { ...cloneCore(s), ...calmOf(s) };
}

/** Restore a snapshot as a live state. */
export function fromSnapshot(snap: BattleSnapshot, turnStart: BattleSnapshot | null): BattleState {
  return { ...cloneCore(snap), turnStart, ...calmOf(snap) };
}

export function cloneGame(g: GameState): GameState {
  return {
    version: g.version,
    run: g.run
      ? {
          ...g.run,
          regionsDone: g.run.regionsDone.slice(),
          regionMaps: { ...g.run.regionMaps },
          upgrades: g.run.upgrades.slice(),
          pages: g.run.pages.slice(),
          totals: { ...g.run.totals },
          ...(g.run.party ? { party: g.run.party.slice() } : {}),
          ...(g.run.extras ? { extras: g.run.extras.slice() } : {}),
        }
      : null,
    battle: g.battle ? cloneBattle(g.battle) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------------------------

export function defOf(c: Content, u: Unit): UnitDef {
  const d = c.units[u.def];
  if (!d) throw new RangeError(`unknown unit def ${u.def}`);
  return d;
}

export const inBounds = (s: BattleState, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < s.width && y < s.height;

/** The tile at (x, y). Callers check bounds first. */
export const tileAt = (s: BattleState, x: number, y: number): Tile => s.tiles[y * s.width + x]!;

/** The unit whose footprint covers (x, y), or null. */
export function unitAt(s: BattleState, x: number, y: number): Unit | null {
  for (const u of s.units) {
    if (u.size === 1) {
      if (u.x === x && u.y === y) return u;
    } else if (x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size) return u;
  }
  return null;
}

export function unitById(s: BattleState, id: string): Unit | null {
  for (const u of s.units) if (u.id === id) return u;
  return null;
}

export const hasUpgrade = (s: BattleState, up: UpgradeId): boolean => s.upgrades.includes(up);

export const walkableKind = (k: Tile['kind']): boolean =>
  k === 'ground' || k === 'water' || k === 'ice';

/** Every tile of a unit's footprint, reading order. */
export function footprint(u: Unit): Coord[] {
  if (u.size === 1) return [{ x: u.x, y: u.y }];
  const out: Coord[] = [];
  for (let y = u.y; y < u.y + u.size; y++)
    for (let x = u.x; x < u.x + u.size; x++) out.push({ x, y });
  return out;
}

/** A Siphon that can drink: lightning feeds it (R-7.4). A frozen Siphon is just an ice block. */
export const isDrinker = (c: Content, u: Unit): boolean => !u.frozen && defOf(c, u).drinksLightning;

/** The Maelstrom's eye: pushing a unit into it gets the unit eaten (R-6 step 2). */
export const isEater = (c: Content, u: Unit): boolean =>
  u.phase === 1 && defOf(c, u).attack.kind === 'pull';

/** Can Rime or Frost freeze it? The Engine can't (R-11.8): content says so with `freezable: false`. */
export const canFreeze = (c: Content, u: Unit): boolean =>
  defOf(c, u).freezable !== false && !u.submerged;

/** Does a wright own this ability (by content)? */
export const hasAbility = (c: Content, u: Unit, a: AbilityId): boolean =>
  defOf(c, u).abilities.includes(a);

/**
 * R-2.2: a tile conducts iff it is water, or ground with wet > 0, and it holds no frozen unit
 * and is not part of a boss footprint (unless the boss is `conductive`, R-12.x proposal). Ice never
 * conducts. bossfeel15: a `mire` boss's tile always conducts.
 */
export function conducts(ctx: Ctx, x: number, y: number): boolean {
  const s = ctx.s;
  if (!inBounds(s, x, y)) return false;
  const t = tileAt(s, x, y);
  const u = unitAt(s, x, y);
  // bossfeel15: a `mire` boss (the Dredger's wheel) is always wet: it conducts wherever it stands.
  if (u && !u.frozen && !u.submerged && defOf(ctx.c, u).exploit === 'mire') return true;
  if (!(t.kind === 'water' || (t.kind === 'ground' && t.wet > 0))) return false;
  if (!u) return true;
  if (u.frozen) return false;
  const def = defOf(ctx.c, u);
  if (def.boss && !def.conductive) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The battle's end (R-10.5, R-12)
// ---------------------------------------------------------------------------------------------

/** Lose now: nothing after this resolves (R-10.5). Throws BattleOver. */
export function lose(ctx: Ctx, reason: 'glassEmpty' | 'wrightsDown'): never {
  const s = ctx.s;
  s.phase = 'lost';
  s.result = { outcome: 'lost', reason };
  s.turnStart = null;
  ctx.ev.push({ type: 'battleLost', reason });
  throw new BattleOver();
}

export function win(
  ctx: Ctx,
  reason: 'survived' | 'shoreCleared' | 'bossDefeated' | 'engineBroken',
): void {
  const s = ctx.s;
  s.phase = 'won';
  s.result = { outcome: 'won', reason };
  s.turnStart = null;
  ctx.ev.push({ type: 'battleWon', reason });
}

/**
 * The early wins (R-12.3), checked after each action and each step. Returns true if the battle
 * is won (now or already).
 * - Boss battles (turn limit 0, kind boss or final): won when no boss is left.
 * - Regular battles: won when the shore is clear, no Drowned on the board. Pending spawn marks,
 *   hidden ones included, are cancelled: they wash out with the win (`battleWon` clears them).
 */
export function checkWin(ctx: Ctx): boolean {
  const s = ctx.s;
  if (s.phase !== 'player' && s.phase !== 'deploy') return s.phase === 'won';
  if (s.kind === 'battle') {
    if (s.phase !== 'player') return false;
    for (const u of s.units) if (u.side === 'drowned') return false;
    // battles13: the shore is clear only once no wave is still coming (R-12.3).
    if (wavesLeft(s) > 0) return false;
    win(ctx, 'shoreCleared');
    return true;
  }
  for (const u of s.units) if (u.side === 'drowned' && defOf(ctx.c, u).boss) return false;
  win(ctx, s.kind === 'final' ? 'engineBroken' : 'bossDefeated');
  return true;
}

// ---------------------------------------------------------------------------------------------
// Waves (R-11.3, battles13)
// ---------------------------------------------------------------------------------------------

/**
 * How many marks the schedule asks for this turn (before the cap): the schedule's entry; past its
 * end, the `spawnCycle` if the map has one, else the last entry in a boss or final battle, else 0.
 * On Easy (battles13, offered after a loss) every wave is halved, rounded down.
 */
export function marksThisTurn(
  s: Pick<BattleState, 'turn' | 'kind' | 'spawnSchedule' | 'spawnCycle'> &
    Partial<Pick<BattleState, 'easy' | 'difficulty'>>,
): number {
  let k = scheduledMarks(s);
  // difficulty20 (R-14.7): Tempest adds marks to every turn that has a wave, before Easy halves.
  if (k > 0) k += battleDifficulty(s).waveBonus;
  return s.easy ? Math.floor(k / 2) : k;
}

function scheduledMarks(
  s: Pick<BattleState, 'turn' | 'kind' | 'spawnSchedule' | 'spawnCycle'>,
): number {
  const sched = s.spawnSchedule;
  const k = sched[s.turn - 1];
  if (k !== undefined) return k;
  const cyc = s.spawnCycle;
  if (cyc && cyc.length > 0) return cyc[(s.turn - 1 - sched.length) % cyc.length]!;
  return s.kind !== 'battle' && sched.length > 0 ? sched[sched.length - 1]! : 0;
}

/**
 * Waves still to come in a regular battle (battles13): the marks on the board now plus the turns
 * after this one (before the final turn, which places none) whose schedule asks for marks. 0 for
 * boss and final battles, which are won by the boss, not the shore. Deterministic: it reads only
 * the schedule, never the spawn stream, so a preview and the result agree.
 */
export function wavesLeft(
  s: Pick<
    BattleState,
    'turn' | 'kind' | 'spawnSchedule' | 'spawnCycle' | 'turnLimit' | 'spawns' | 'phase'
  > &
    Partial<Pick<BattleState, 'easy' | 'difficulty'>>,
): number {
  if (s.kind !== 'battle' || s.turnLimit <= 0) return 0;
  let n = s.spawns.length > 0 ? 1 : 0;
  // In the deploy phase turn 1's marks are not placed yet; the opening marks (R-10.1b) already
  // on the board rise with them, as one wave.
  const from = s.phase === 'deploy' && n === 0 ? s.turn : s.turn + 1;
  for (let t = Math.max(1, from); t < s.turnLimit; t++) {
    if (marksThisTurn({ ...s, turn: t }) > 0) n++;
  }
  return n;
}

/**
 * calm16 (R-10.1b): is this the calm opening turn's player phase? No Drowned telegraph on it, so
 * the screen shows only the rings and their "they rise next turn" line.
 */
export const isCalmTurn = (s: Pick<BattleState, 'phase'> & Partial<Pick<BattleState, 'calm'>>) =>
  s.phase === 'player' && s.calm === true;

/** The last turn on which a wave surfaces (0 if none): after it, clearing the shore wins. */
export function lastWaveTurn(
  s: Pick<BattleState, 'kind' | 'spawnSchedule' | 'spawnCycle' | 'turnLimit'> &
    Partial<Pick<BattleState, 'easy' | 'difficulty'>>,
): number {
  if (s.kind !== 'battle' || s.turnLimit <= 0) return 0;
  let last = 0;
  for (let t = 1; t < s.turnLimit; t++) if (marksThisTurn({ ...s, turn: t }) > 0) last = t;
  return last;
}
