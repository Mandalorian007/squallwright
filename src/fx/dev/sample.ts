/**
 * The fx dev scene's sample battle and its scripted moments. There is no rules engine on main
 * yet, so each moment is a hand-written list of event groups (shaped as the rules will emit
 * them, C5) plus a tiny `apply` that moves the sample state along so the stand-in board stays
 * in step. Dev only: nothing here is the rules.
 */
import { createRng } from '../../rules/rng';
import type {
  AlmanacCard,
  BattleState,
  Coord,
  GameEvent,
  GameState,
  Tile,
  TileKind,
  Unit,
} from '../../rules/types';

/** The Reedwater sample: a river, wet ground, a chasm, rocks and three houses. */
const MAP = [
  'wwwgghgr',
  'wwgddggg',
  'gwwdggcg',
  'ggwwghgg',
  'ghgwwggr',
  'ggggwwgg',
  'rggggwwg',
  'ggrggwww',
];

function unit(
  id: string,
  def: string,
  side: Unit['side'],
  x: number,
  y: number,
  size: 1 | 2 = 1,
): Unit {
  return {
    id,
    def,
    side,
    x,
    y,
    size,
    hp: 3,
    maxHp: 3,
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

export function card(kind: AlmanacCard['kind'], extra: Partial<AlmanacCard> = {}): AlmanacCard {
  return { kind, wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0, ...extra };
}

export function sampleState(): GameState {
  const tiles: Tile[] = [];
  for (const row of MAP)
    for (const ch of row) {
      const kind: TileKind =
        ch === 'w'
          ? 'water'
          : ch === 'h'
            ? 'house'
            : ch === 'r'
              ? 'rock'
              : ch === 'c'
                ? 'chasm'
                : 'ground';
      tiles.push({ kind, wet: ch === 'd' ? 2 : 0, hits: 0 });
    }
  const rng = createRng('fx-sample');
  const battle: BattleState = {
    mapId: 'fx-sample',
    regionId: 'reedwater',
    kind: 'final',
    width: 8,
    height: 8,
    tiles,
    units: [
      unit('wren', 'wren', 'wright', 3, 1),
      unit('osric', 'osric', 'wright', 5, 2),
      unit('hesper', 'hesper', 'wright', 2, 4),
      unit('d1', 'beetle', 'drowned', 4, 3),
      unit('d2', 'siphon', 'drowned', 4, 5),
      unit('d3', 'shellback', 'drowned', 6, 4),
      unit('d4', 'spitter', 'drowned', 6, 1),
      unit('boss', 'maelstrom', 'drowned', 5, 6, 2),
    ],
    deploy: [],
    spawnZone: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
    ],
    spawns: [
      { x: 0, y: 0, def: 'beetle', hidden: false },
      { x: 1, y: 1, def: 'beetle', hidden: false },
    ],
    spawnSchedule: [2],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    turn: 2,
    turnLimit: 0,
    phase: 'player',
    glass: 5,
    glassMax: 5,
    almanac: {
      deck: [],
      discard: [],
      current: card('rain', { axis: 'row', bands: [1] }),
      wideNext: false,
    },
    upgrades: [],
    rewindsLeft: 1,
    turnStart: null,
    seq: 0,
    lastAbilitySeq: -1,
    nextOrder: 1,
    nextUnitNum: 5,
    rng: { ai: rng, weather: rng, deck: rng, spawn: rng },
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    result: null,
  };
  return { version: 1, run: null, battle };
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

function tileAt(b: BattleState, c: Coord): Tile | undefined {
  if (c.x < 0 || c.y < 0 || c.x >= b.width || c.y >= b.height) return undefined;
  return b.tiles[c.y * b.width + c.x];
}

function unitAt(b: BattleState, c: Coord): Unit | undefined {
  return b.units.find((u) => c.x >= u.x && c.x < u.x + u.size && c.y >= u.y && c.y < u.y + u.size);
}

export function conducts(b: BattleState, c: Coord): boolean {
  const t = tileAt(b, c);
  if (!t) return false;
  const u = unitAt(b, c);
  if (u?.frozen) return false;
  return t.kind === 'water' || (t.kind === 'ground' && t.wet > 0);
}

/**
 * A strike's chain, as event groups: the strike, then one group per BFS depth through
 * conducting tiles (water, wet ground; ice and frozen units stop it, a Siphon drinks it).
 */
export function chainGroups(
  b: BattleState,
  at: Coord,
  source: 'bolt' | 'squall' | 'engine',
  from: Coord | null = null,
): GameEvent[][] {
  const groups: GameEvent[][] = [[{ type: 'strike', at, source, from }]];
  const hitUnit = unitAt(b, at);
  if (hitUnit?.def === 'siphon') {
    groups.push([siphonFed(hitUnit, at)]);
    return groups;
  }
  if (!conducts(b, at)) return groups;
  const seen = new Set([`${at.x},${at.y}`]);
  let frontier: Coord[] = [at];
  for (let depth = 1; frontier.length > 0 && depth < 12; depth++) {
    const g: GameEvent[] = [];
    const next: Coord[] = [];
    for (const c of frontier) {
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const) {
        const n = { x: c.x + dx, y: c.y + dy };
        const k = `${n.x},${n.y}`;
        if (seen.has(k) || !conducts(b, n)) continue;
        seen.add(k);
        g.push({ type: 'chain', from: c, to: n, depth, jump: false });
        const u = unitAt(b, n);
        if (u?.def === 'siphon') g.push(siphonFed(u, n));
        else next.push(n);
      }
    }
    if (g.length) groups.push(g);
    frontier = next;
  }
  return groups;
}

function siphonFed(u: Unit, at: Coord): GameEvent {
  return {
    type: 'siphonFed',
    unit: u.id,
    at,
    chargeBefore: u.charge,
    chargeAfter: Math.min(2, u.charge + 1),
  };
}

/** Move the sample state along for one group (enough for the stand-in board to follow). */
export function apply(s: GameState, events: readonly GameEvent[]): void {
  const b = s.battle;
  if (!b) return;
  const byId = (id: string) => b.units.find((u) => u.id === id);
  for (const e of events) {
    switch (e.type) {
      case 'move':
      case 'enemyMove': {
        const u = byId(e.unit);
        const to = e.path[e.path.length - 1];
        if (u && to) {
          u.x = to.x;
          u.y = to.y;
        }
        break;
      }
      case 'push': {
        const u = byId(e.unit);
        if (u) {
          u.x = e.to.x;
          u.y = e.to.y;
        }
        break;
      }
      case 'death':
      case 'fall':
      case 'eaten':
        b.units = b.units.filter((u) => u.id !== e.unit);
        break;
      case 'freeze': {
        const u = byId(e.unit);
        if (u) u.frozen = true;
        break;
      }
      case 'thaw': {
        const u = byId(e.unit);
        if (u) u.frozen = false;
        break;
      }
      case 'tile': {
        const t = tileAt(b, e.at);
        if (t) {
          t.kind = e.to;
          t.wet = 0;
        }
        break;
      }
      case 'wet':
        for (const c of e.tiles) {
          const t = tileAt(b, c);
          if (t?.kind === 'ground') t.wet = e.turns;
        }
        break;
      case 'dry':
        for (const c of e.tiles) {
          const t = tileAt(b, c);
          if (t) t.wet = 0;
        }
        break;
      case 'almanacDraw':
        b.almanac.current = e.card;
        b.spawns.forEach((sp, i) => {
          sp.hidden = e.card.kind === 'fog' && i < e.card.hide;
        });
        break;
      case 'siphonFed': {
        const u = byId(e.unit);
        if (u) u.charge = e.chargeAfter;
        break;
      }
      case 'bossPhase': {
        const u = byId(e.unit);
        if (u) {
          u.phase = 2;
          u.hp = e.hp;
        }
        break;
      }
      case 'surface':
        b.units.push(unit(e.unit, e.def, 'drowned', e.at.x, e.at.y));
        break;
      case 'houseHit': {
        const t = tileAt(b, e.at);
        if (t) t.hits++;
        break;
      }
      default:
        break;
    }
  }
}

/** Ground tiles of a band, for a rain card's `wet` event. */
export function bandGround(b: BattleState, axis: 'row' | 'col', band: number): Coord[] {
  const out: Coord[] = [];
  const len = axis === 'row' ? b.width : b.height;
  for (let i = 0; i < len; i++) {
    const c = axis === 'row' ? { x: i, y: band } : { x: band, y: i };
    if (tileAt(b, c)?.kind === 'ground') out.push(c);
  }
  return out;
}

export function bandWater(b: BattleState, axis: 'row' | 'col', band: number): Coord[] {
  const out: Coord[] = [];
  const len = axis === 'row' ? b.width : b.height;
  for (let i = 0; i < len; i++) {
    const c = axis === 'row' ? { x: i, y: band } : { x: band, y: i };
    if (tileAt(b, c)?.kind === 'water' && !unitAt(b, c)) out.push(c);
  }
  return out;
}

export { unitAt };
