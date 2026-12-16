/**
 * STUB (Phase A): a small `Content` pack behind C6, until the content lane's `loadContent()`
 * lands on main. Numbers follow docs/rules.md (R-4.1, R-4.4, R-11.1); the maps are plain test
 * boards, not designed levels. Delete this file once `src/content/index.ts` is in.
 */
import type { AbilityDef, Content, MapDef, UnitDef } from '../../rules/types';

const wright = (id: 'wren' | 'osric' | 'hesper', name: string, abilities: UnitDef['abilities']) =>
  ({
    id,
    name,
    side: 'wright',
    hp: 3,
    move: 3,
    size: 1,
    armor: 0,
    braced: false,
    flier: false,
    boss: false,
    drinksLightning: false,
    attack: { kind: 'none' },
    abilities,
    nextPhase: null,
  }) satisfies UnitDef;

const drowned = (id: string, name: string, hp: number, move: number, extra: Partial<UnitDef>) =>
  ({
    id,
    name,
    side: 'drowned',
    hp,
    move,
    size: 1,
    armor: 0,
    braced: false,
    flier: false,
    boss: false,
    drinksLightning: false,
    attack: { kind: 'melee', damage: 1 },
    abilities: [],
    nextPhase: null,
    ...extra,
  }) satisfies UnitDef;

const ability = (a: AbilityDef): AbilityDef => a;

const MAP_ROWS: Record<string, string[]> = {
  // A river down the middle: Bolt chains along it.
  'reedwater-1': [
    'gggggggg',
    'gghggwgg',
    'gggggwgg',
    'gggggwgg',
    'ggrggwwg',
    'gggggggh',
    'ghgggggg',
    'gggggggg',
  ],
  // A chasm edge on the east: push them off.
  'reedwater-2': [
    'gggggggg',
    'gggggggc',
    'ghggwggc',
    'ggggwggc',
    'gggwwggc',
    'gggggghc',
    'gggrgggg',
    'gggggggg',
  ],
  // Two houses behind a rock wall.
  'reedwater-3': [
    'gggggggg',
    'ggwwgggg',
    'ggwggggg',
    'ggggrrgg',
    'gggghhgg',
    'gggggggg',
    'gggdddgg',
    'gggggggg',
  ],
};

const north = (y: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((x) => ({ x, y }));

function map(id: string, name: string, units: MapDef['units']): MapDef {
  return {
    id,
    name,
    region: 'reedwater',
    kind: 'battle',
    rows: MAP_ROWS[id] ?? [],
    deploy: [
      { x: 2, y: 6 },
      { x: 3, y: 6 },
      { x: 4, y: 6 },
      { x: 5, y: 6 },
      { x: 3, y: 7 },
      { x: 4, y: 7 },
    ],
    spawnZone: [...north(0), ...north(1)],
    units,
    spawnSchedule: [2, 2, 2, 1, 0],
    turnLimit: 5,
  };
}

export function loadStubContent(): Content {
  return {
    units: {
      wren: wright('wren', 'Wren Tallow', ['bolt']),
      osric: wright('osric', 'Osric Vane', ['gust', 'draft']),
      hesper: wright('hesper', 'Hesper Rime', ['rime']),
      beetle: drowned('beetle', 'Brine beetle', 2, 3, {}),
      spitter: drowned('spitter', 'Spitter', 2, 2, {
        attack: { kind: 'lob', damage: 1, minRange: 2, maxRange: 4 },
      }),
      shellback: drowned('shellback', 'Shellback', 3, 2, {
        armor: 1,
        braced: true,
        attack: { kind: 'melee', damage: 2 },
      }),
    },
    abilities: {
      bolt: ability({
        id: 'bolt',
        wright: 'wren',
        name: 'Bolt',
        text: 'Strike a tile up to 4 away in a line for 2. Chains through water.',
        minRange: 1,
        maxRange: 4,
        damage: 2,
        size: 0,
      }),
      gust: ability({
        id: 'gust',
        wright: 'osric',
        name: 'Gust',
        text: 'Push everything in a 3-tile line one tile.',
        minRange: 1,
        maxRange: 1,
        damage: 0,
        size: 3,
      }),
      draft: ability({
        id: 'draft',
        wright: 'osric',
        name: 'Draft',
        text: 'Pull one unit a tile toward Osric.',
        minRange: 2,
        maxRange: 3,
        damage: 0,
        size: 1,
      }),
      rime: ability({
        id: 'rime',
        wright: 'hesper',
        name: 'Rime',
        text: 'Freeze a unit, or turn water to ice.',
        minRange: 1,
        maxRange: 1,
        damage: 0,
        size: 1,
      }),
    },
    upgrades: {
      arc: { id: 'arc', wright: 'wren', name: 'Arc', text: 'Chains jump a gap.' },
      grounded: { id: 'grounded', wright: 'wren', name: 'Grounded', text: 'Wrights ignore Bolt.' },
      squall: { id: 'squall', wright: 'osric', name: 'Squall', text: 'Gust pushes two tiles.' },
      crosswind: {
        id: 'crosswind',
        wright: 'osric',
        name: 'Crosswind',
        text: 'Also push sideways.',
      },
      shatter: {
        id: 'shatter',
        wright: 'hesper',
        name: 'Shatter',
        text: 'Frozen enemies take +2.',
      },
      glacier: { id: 'glacier', wright: 'hesper', name: 'Glacier', text: 'Rime covers two tiles.' },
    },
    maps: {
      'reedwater-1': map('reedwater-1', 'Mill Reach', [
        { def: 'beetle', x: 3, y: 2 },
        { def: 'beetle', x: 6, y: 3 },
      ]),
      'reedwater-2': map('reedwater-2', 'Cliff Mill', [
        { def: 'beetle', x: 5, y: 2 },
        { def: 'spitter', x: 2, y: 1 },
      ]),
      'reedwater-3': map('reedwater-3', 'Fen Wall', [
        { def: 'shellback', x: 4, y: 2 },
        { def: 'beetle', x: 1, y: 3 },
      ]),
    },
    regions: {
      reedwater: {
        id: 'reedwater',
        name: 'Reedwater',
        order: 'free',
        battles: 3,
        mapPool: ['reedwater-1', 'reedwater-2', 'reedwater-3'],
        bossMap: 'reedwater-3',
        enemyPool: [
          { def: 'beetle', weight: 3 },
          { def: 'spitter', weight: 2 },
          { def: 'shellback', weight: 1 },
        ],
        deck: [
          { kind: 'rain', count: 4 },
          { kind: 'gust', count: 3 },
          { kind: 'frost', count: 2 },
          { kind: 'calm', count: 2 },
        ],
      },
    },
  };
}
