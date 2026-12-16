/**
 * A stand-in BattleState from a rules situation (src/rules/situations/fixtures.ts), built by hand
 * so the HUD's dev scene and tests run without the battle lane's `newBattle`. Not for play: it
 * only fills what the HUD reads.
 */
import { loadContent } from '../content';
import { createRng } from '../rules/rng';
import type { Situation } from '../rules/situations/fixtures';
import type { BattleState, Tile, TileKind, Unit } from '../rules/types';

const CONTENT = loadContent();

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

/** A BattleState for a situation, by hand (the rules lane's newBattle does this for real). */
export function battleOf(s: Situation): BattleState {
  const rows = s.map.rows;
  const width = rows[0]?.length ?? 0;
  const height = rows.length;
  const tiles: Tile[] = [];
  for (const row of rows) {
    for (const ch of row) {
      tiles.push({ kind: TILE_OF[ch] ?? 'ground', wet: ch === 'd' ? 2 : 0, hits: 0 });
    }
  }
  for (const w of s.wet ?? []) {
    const t = tiles[w.y * width + w.x];
    if (t) t.wet = w.turns;
  }
  let order = 0;
  const units: Unit[] = s.units.map((u) => {
    const wright = u.def === 'wren' || u.def === 'osric' || u.def === 'hesper';
    const max = CONTENT.units[u.def]?.hp ?? 2;
    return {
      id: u.id,
      def: u.def,
      side: wright ? 'wright' : 'drowned',
      x: u.x,
      y: u.y,
      size: CONTENT.units[u.def]?.size ?? 1,
      hp: u.hp ?? max,
      maxHp: max,
      frozen: false,
      mired: false,
      charge: 0,
      order: wright ? 0 : ++order,
      moved: false,
      acted: false,
      moveFrom: null,
      moveSeq: -1,
      intent: u.intent ?? null,
      phase: 1,
    };
  });
  const rng = createRng(`hud-${s.id}`);
  const b: BattleState = {
    mapId: s.map.id,
    regionId: s.map.region,
    kind: s.map.kind,
    width,
    height,
    tiles,
    units,
    deploy: [],
    spawnZone: [],
    spawns: s.spawns.map((m) => ({ ...m })),
    spawnSchedule: [0],
    enemyPool: [],
    turn: s.turn,
    turnLimit: s.map.turnLimit,
    phase: 'player',
    glass: s.glass,
    glassMax: 7,
    almanac: { deck: [], discard: [], current: { ...s.card }, wideNext: false },
    upgrades: [],
    rewindsLeft: 1,
    turnStart: null,
    seq: 0,
    lastAbilitySeq: -1,
    nextOrder: order + 1,
    nextUnitNum: 1,
    rng: { ai: rng, weather: { ...rng }, deck: { ...rng }, spawn: { ...rng } },
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    result: null,
  };
  const { turnStart: _t, ...snap } = b;
  b.turnStart = structuredClone(snap);
  return b;
}
