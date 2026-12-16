/**
 * The board tells the truth about Osric's kills (osric9): a frozen Drowned that slides when
 * pushed, a bump that shatters a frozen Drowned, and Draft's yank and the bump at the end of its
 * pull. For each, on the real content: the action is legal, the preview the scene shows (the
 * rules' `previewAction`, its summary and the units it leaves) is the state Confirm leaves, and
 * the events the board plays back land on that same state (the dev event shadow finds nothing).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { Action, AlmanacCard, BattleSetup, GameState, MapDef } from '../rules/types';
import { eventMismatches } from './event-shadow';

const content = loadContent();
const rules = createRules(content);

const calm: AlmanacCard = {
  kind: 'calm',
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};

type U = NonNullable<BattleSetup['start']>['units'][number];

function start(units: U[], rows = ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg']) {
  const map: MapDef = {
    id: 'osric-truth',
    name: 'Osric truth',
    region: 'reedwater',
    kind: 'battle',
    rows,
    deploy: [],
    spawnZone: [],
    units: [],
    spawnSchedule: [0],
    turnLimit: 5,
  };
  const setup: BattleSetup = {
    map,
    seed: 'osric-truth',
    glass: 7,
    glassMax: 7,
    upgrades: [],
    deck: [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: { turn: 1, units, spawns: [], card: calm },
  };
  return { version: 1, run: null, battle: rules.newBattle(setup) } as GameState;
}

const view = (s: GameState) =>
  s.battle!.units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp, frozen: u.frozen }));

/** Preview, then Confirm: the two must agree, and the event stream must tell the result. */
function confirm(s: GameState, action: Action) {
  expect(rules.legalActions(s)).toContainEqual(action);
  const preview = rules.previewAction(s, action);
  const result = rules.applyAction(s, action);
  expect(view(preview.state)).toEqual(view(result.state));
  expect(preview.events).toEqual(result.events);
  const deaths = result.events.filter((e) => e.type === 'death' && e.side === 'drowned').length;
  expect(preview.summary.kills).toBe(deaths);
  expect(eventMismatches(s, result.events, result.state)).toEqual([]);
  return { preview, result };
}

const by = (id: string) => ({ id, def: 'beetle', intent: null });
const unitOf = (s: GameState, id: string) => s.battle!.units.find((u) => u.id === id);

describe('osric9: the preview is the result', () => {
  it('a frozen Drowned slides when pushed, and the bump shatters it', () => {
    const s = start([
      { id: 'osric', def: 'osric', x: 0, y: 3 },
      { id: 'wren', def: 'wren', x: 5, y: 5 },
      { id: 'hesper', def: 'hesper', x: 4, y: 5 },
      { ...by('B0'), x: 1, y: 3 },
      { ...by('B1'), x: 2, y: 3, frozen: true },
      { ...by('B2'), x: 5, y: 3 },
    ]);
    const { preview, result } = confirm(s, {
      type: 'ability',
      unit: 'osric',
      ability: 'gust',
      x: 1,
      y: 3,
    });
    // B1 slid two tiles to the wall of B2, shattered (2 + 2) and sank; B2 took the bump's 2.
    expect(result.events.filter((e) => e.type === 'push' && e.unit === 'B1')).toHaveLength(2);
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B1', amount: 4, mods: ['shatter'] }),
    );
    expect(unitOf(result.state, 'B1')).toBeUndefined();
    expect(unitOf(result.state, 'B2')?.hp).toBe(1);
    expect(preview.summary.kills).toBe(1);
  });

  it('Draft hits a Drowned for 1 and pulls it into a rock for 2: a kill', () => {
    const s = start(
      [
        { id: 'osric', def: 'osric', x: 0, y: 3 },
        { id: 'wren', def: 'wren', x: 5, y: 5 },
        { id: 'hesper', def: 'hesper', x: 4, y: 5 },
        { ...by('B'), x: 3, y: 3 },
      ],
      ['gggggg', 'gggggg', 'gggggg', 'grgggg', 'gggggg', 'gggggg'],
    );
    const { preview, result } = confirm(s, {
      type: 'ability',
      unit: 'osric',
      ability: 'draft',
      x: 3,
      y: 3,
    });
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B', source: 'draft', amount: 1 }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B', source: 'bump', amount: 2 }),
    );
    expect(unitOf(result.state, 'B')).toBeUndefined();
    expect(preview.summary.kills).toBe(1);
  });

  it('Draft pulls a wright clear without hurting her', () => {
    const s = start([
      { id: 'osric', def: 'osric', x: 0, y: 3 },
      { id: 'wren', def: 'wren', x: 3, y: 3 },
      { id: 'hesper', def: 'hesper', x: 4, y: 5 },
      { ...by('B'), x: 5, y: 0 },
    ]);
    const { preview, result } = confirm(s, {
      type: 'ability',
      unit: 'osric',
      ability: 'draft',
      x: 3,
      y: 3,
    });
    expect(unitOf(result.state, 'wren')).toMatchObject({ x: 1, y: 3, hp: 3 });
    expect(result.events.some((e) => e.type === 'damage')).toBe(false);
    expect(preview.summary.kills).toBe(0);
  });
});
