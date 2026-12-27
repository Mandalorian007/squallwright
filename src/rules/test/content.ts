// A minimal Content pack for the rules tests (the content lane writes the real JSON in parallel).
// Numbers follow docs/rules.md R-4.1, R-4.4 and R-11.1.

import type {
  AbilityDef,
  AbilityId,
  Content,
  Coord,
  MapDef,
  RegionDef,
  UnitDef,
  UpgradeDef,
  UpgradeId,
} from '../types';

function unit(p: Partial<UnitDef> & Pick<UnitDef, 'id' | 'side' | 'hp' | 'attack'>): UnitDef {
  return {
    name: p.id,
    move: 0,
    size: 1,
    armor: 0,
    braced: false,
    flier: false,
    boss: false,
    drinksLightning: false,
    abilities: [],
    nextPhase: null,
    ...p,
  };
}

const wright = (id: 'wren' | 'osric' | 'hesper', abilities: AbilityId[]): UnitDef =>
  unit({ id, side: 'wright', hp: 3, move: 3, attack: { kind: 'none' }, abilities });

const UNITS: UnitDef[] = [
  wright('wren', ['bolt']),
  wright('osric', ['gust', 'draft']),
  wright('hesper', ['rime']),
  unit({ id: 'beetle', side: 'drowned', hp: 3, move: 3, attack: { kind: 'melee', damage: 1 } }),
  unit({
    id: 'spitter',
    side: 'drowned',
    hp: 3,
    move: 2,
    attack: { kind: 'lob', damage: 1, minRange: 2, maxRange: 4 },
  }),
  unit({
    id: 'shellback',
    side: 'drowned',
    hp: 3,
    move: 2,
    armor: 2,
    braced: true,
    attack: { kind: 'melee', damage: 2 },
  }),
  unit({
    id: 'siphon',
    side: 'drowned',
    hp: 2,
    move: 3,
    flier: true,
    drinksLightning: true,
    attack: { kind: 'melee', damage: 1 },
  }),
  unit({
    id: 'tidecaller',
    side: 'drowned',
    hp: 2,
    move: 2,
    attack: { kind: 'flood', size: 2, reach: 3 },
  }),
  unit({
    id: 'dredger',
    side: 'drowned',
    hp: 6,
    move: 2,
    boss: true,
    attack: { kind: 'line', length: 3, damage: 1, dig: true },
  }),
  unit({
    id: 'maelstrom',
    side: 'drowned',
    hp: 8,
    size: 2,
    braced: true,
    boss: true,
    attack: { kind: 'pull' },
    nextPhase: 'engine',
  }),
  unit({
    id: 'engine',
    side: 'drowned',
    hp: 6,
    size: 2,
    braced: true,
    boss: true,
    freezable: false,
    attack: { kind: 'strikes', count: 3, damage: 2 },
  }),
];

function ability(
  id: AbilityId,
  wright: AbilityDef['wright'],
  minRange: number,
  maxRange: number,
  damage: number,
  size: number,
): AbilityDef {
  return { id, wright, name: id, text: id, minRange, maxRange, damage, size };
}

const ABILITIES: Record<AbilityId, AbilityDef> = {
  bolt: ability('bolt', 'wren', 1, 4, 2, 1),
  gust: ability('gust', 'osric', 1, 1, 1, 3),
  draft: ability('draft', 'osric', 2, 4, 1, 2),
  rime: ability('rime', 'hesper', 1, 4, 2, 1),
};

const up = (id: UpgradeId, wright: UpgradeDef['wright']): UpgradeDef => ({
  id,
  wright,
  name: id,
  text: id,
});

const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  arc: up('arc', 'wren'),
  grounded: up('grounded', 'wren'),
  headwind: up('headwind', 'osric'),
  crosswind: up('crosswind', 'osric'),
  splinter: up('splinter', 'hesper'),
  glacier: up('glacier', 'hesper'),
  insulate: { ...up('insulate', 'wren'), extra: true },
  gale: { ...up('gale', 'osric'), extra: true },
  hoarfrost: { ...up('hoarfrost', 'hesper'), extra: true },
};

const row = (y: number, xs: number[]): Coord[] => xs.map((x) => ({ x, y }));

function map(
  id: string,
  region: string,
  kind: MapDef['kind'],
  rows: string[],
  units: MapDef['units'],
  spawnSchedule: number[],
): MapDef {
  return {
    id,
    name: id,
    region,
    kind,
    rows,
    deploy: [...row(6, [1, 3, 5]), ...row(7, [2, 6])],
    spawnZone: [...row(0, [0, 1, 2, 3, 5, 6, 7]), ...row(1, [0, 3, 4, 6, 7])],
    units,
    spawnSchedule,
    turnLimit: kind === 'battle' ? 5 : 0,
  };
}

// Every tile kind appears: g ground, d wet, w water, i ice, c chasm, r rock, M mountain, h house.
const MAPS: MapDef[] = [
  map(
    'marsh-a',
    'test-fens',
    'battle',
    [
      'gggghggg',
      'gwwggrgg',
      'ggwgggcg',
      'gdwwgggg',
      'gggiiggg',
      'ghggMgcg',
      'gggggggg',
      'gggghggg',
    ],
    [
      { def: 'beetle', x: 2, y: 0 },
      { def: 'spitter', x: 6, y: 1 },
    ],
    [2, 2, 1, 1],
  ),
  map(
    'marsh-b',
    'test-fens',
    'battle',
    [
      'ggrggggg',
      'gwwwwggg',
      'gggdgchg',
      'hgggggcg',
      'ggwwiggg',
      'ggggggMg',
      'gggggggh',
      'gggggggh',
    ],
    [
      { def: 'siphon', x: 3, y: 1 },
      { def: 'shellback', x: 6, y: 0 },
      { def: 'tidecaller', x: 0, y: 1 },
    ],
    [1, 2, 2, 1],
  ),
  map(
    'marsh-c',
    'test-fens',
    'battle',
    [
      'gggggggg',
      'gggggggg',
      'ggwwwwgg',
      'gcgddggh',
      'gcggggrg',
      'ggighggg',
      'gggggggg',
      'hggggggg',
    ],
    [{ def: 'beetle', x: 4, y: 1 }],
    [3, 2, 2, 2],
  ),
  map(
    'marsh-d',
    'test-fens',
    'battle',
    [
      'gggggggg',
      'ggggwggg',
      'ggrgwggg',
      'ggggwggh',
      'hgggwggg',
      'ggggwggg',
      'gggggggg',
      'ggghgggg',
    ],
    [{ def: 'spitter', x: 1, y: 0 }],
    [2, 2, 2, 2],
  ),
  map(
    'dredger-lair',
    'test-fens',
    'boss',
    [
      'gggggggg',
      'ggwggggg',
      'ggwgghgg',
      'hgggggcg',
      'gggwwggg',
      'ggggggMg',
      'gggggggg',
      'gggghggg',
    ],
    [{ def: 'dredger', x: 4, y: 1 }],
    [1, 1, 2],
  ),
  map(
    'the-mouth',
    'test-bay',
    'final',
    [
      'gggggggg',
      'gggggggh',
      'ggwggggg',
      'gggggggg',
      'gggggwgg',
      'hgggggcg',
      'gggggggg',
      'gggghggg',
    ],
    [{ def: 'maelstrom', x: 3, y: 2 }],
    [1, 1, 2],
  ),
];

const deck: RegionDef['deck'] = [
  { kind: 'rain', count: 4 },
  { kind: 'gust', count: 3 },
  { kind: 'frost', count: 2 },
  { kind: 'squall', count: 1 },
  { kind: 'fog', count: 1 },
  { kind: 'calm', count: 2 },
];

const REGIONS: RegionDef[] = [
  {
    id: 'test-fens',
    name: 'Test fens',
    order: 'free',
    battles: 3,
    mapPool: ['marsh-a', 'marsh-b', 'marsh-c', 'marsh-d'],
    bossMap: 'dredger-lair',
    enemyPool: [
      { def: 'beetle', weight: 4 },
      { def: 'spitter', weight: 2 },
      { def: 'shellback', weight: 1 },
      { def: 'siphon', weight: 1 },
      { def: 'tidecaller', weight: 1 },
    ],
    deck,
  },
  {
    id: 'test-bay',
    name: 'Test bay',
    order: 'last',
    battles: 0,
    mapPool: [],
    bossMap: 'the-mouth',
    enemyPool: [
      { def: 'beetle', weight: 3 },
      { def: 'siphon', weight: 1 },
    ],
    deck: [
      { kind: 'rain', count: 2 },
      { kind: 'gust', count: 2 },
      { kind: 'frost', count: 2 },
      { kind: 'squall', count: 2 },
      { kind: 'fog', count: 2 },
      { kind: 'calm', count: 2 },
    ],
  },
];

const byId = <T extends { id: string }>(xs: T[]): Record<string, T> =>
  Object.fromEntries(xs.map((x) => [x.id, x]));

export const TEST_CONTENT: Content = {
  units: byId(UNITS),
  abilities: ABILITIES,
  upgrades: UPGRADES,
  maps: byId(MAPS),
  regions: byId(REGIONS),
};
