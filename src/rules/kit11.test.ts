// kit11 (docs/design/kit11.md): Gust as a hurl, Rime as a lance. The abilities take these styles
// from content (`AbilityDef.style`); the classic kit stays the default until the build lane flips.

import { describe, expect, it } from 'vitest';
import { createRules } from './index';
import { TEST_CONTENT } from './test/content';
import type {
  Action,
  AlmanacCard,
  BattleSetup,
  Content,
  GameEvent,
  GameState,
  UpgradeId,
} from './types';

const KIT11: Content = {
  ...TEST_CONTENT,
  abilities: {
    ...TEST_CONTENT.abilities,
    gust: { ...TEST_CONTENT.abilities.gust, style: 'hurl', minRange: 1, maxRange: 3, damage: 3 },
    rime: { ...TEST_CONTENT.abilities.rime, style: 'lance', minRange: 1, maxRange: 4, damage: 2 },
  },
};
const rules = createRules(KIT11);

const calm: AlmanacCard = {
  kind: 'calm',
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};
const OPEN = ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'];
type U = { id: string; def: string; x: number; y: number; hp?: number; intent?: null };

function setup(units: U[], o: { rows?: string[]; upgrades?: UpgradeId[] } = {}): GameState {
  const s: BattleSetup = {
    map: {
      id: 'test-board',
      name: 'Test board',
      region: 'test-fens',
      kind: 'battle',
      rows: o.rows ?? OPEN,
      deploy: [],
      spawnZone: [],
      units: [],
      spawnSchedule: [0],
      turnLimit: 5,
    },
    seed: 'kit11-test',
    glass: 7,
    glassMax: 7,
    upgrades: o.upgrades ?? [],
    deck: [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: { turn: 1, units, spawns: [], card: calm },
  };
  return { version: 1, run: null, battle: rules.newBattle(s) };
}

const wren = (x: number, y: number): U => ({ id: 'wren', def: 'wren', x, y });
const osric = (x: number, y: number): U => ({ id: 'osric', def: 'osric', x, y });
const hesper = (x: number, y: number): U => ({ id: 'hesper', def: 'hesper', x, y });
const foe = (id: string, def: string, x: number, y: number, hp?: number): U => ({
  id,
  def,
  x,
  y,
  intent: null,
  ...(hp ? { hp } : {}),
});

function play(state: GameState, actions: Action[]) {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = rules.applyAction(state, a);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}
const unit = (s: GameState, id: string) => s.battle!.units.find((u) => u.id === id);
const gust = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'osric',
  ability: 'gust',
  x,
  y,
});
const rime = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'hesper',
  ability: 'rime',
  x,
  y,
});
const targets = (s: GameState, unitId: string, ability: Action & { type: 'ability' }) =>
  rules
    .legalActions(s)
    .filter((a) => a.type === 'ability' && a.unit === unitId && a.ability === ability.ability)
    .map((a) => (a.type === 'ability' ? `${a.x},${a.y}` : ''))
    .sort();

describe('kit11 Gust: the hurl (R-4.4k, R-6.7)', () => {
  it('targets the first unit 1–3 away in each direction, passing over terrain', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'grgggg', 'gggggg', 'gggggg'];
    const s = setup(
      [osric(0, 3), hesper(5, 5), wren(5, 0), foe('A', 'beetle', 2, 3), foe('B', 'beetle', 3, 3)],
      { rows },
    );
    // East: the rock at (1,3) doesn't block; A is first, B behind it is not a target.
    expect(targets(s, 'osric', gust(0, 0) as Action & { type: 'ability' })).toEqual(['2,3']);
  });

  it('flies to the board edge and slams into the storm wall for 3: a kill', () => {
    const s = setup([osric(0, 3), hesper(5, 5), wren(5, 0), foe('B', 'beetle', 1, 3)]);
    const { state, events } = play(s, [gust(1, 3)]);
    expect(unit(state, 'B')).toBeUndefined();
    const pushes = events.filter((e) => e.type === 'push');
    expect(pushes).toHaveLength(4); // (1,3) → (5,3)
    expect(events.some((e) => e.type === 'pushEdge')).toBe(true);
    expect(events.find((e) => e.type === 'damage')).toMatchObject({ unit: 'B', amount: 3 });
  });

  it('billiards: slams into another Drowned and both take 3', () => {
    const s = setup([
      osric(0, 3),
      hesper(5, 5),
      wren(5, 0),
      foe('A', 'beetle', 1, 3),
      foe('B', 'beetle', 4, 3),
    ]);
    const { state, events } = play(s, [gust(1, 3)]);
    expect(unit(state, 'A')).toBeUndefined();
    expect(unit(state, 'B')).toBeUndefined();
    expect(events.filter((e) => e.type === 'death')).toHaveLength(2);
  });

  it('a slam into a wright costs the wright 1, the Drowned 3', () => {
    const s = setup([osric(0, 3), hesper(3, 3), wren(5, 0), foe('A', 'beetle', 1, 3)]);
    const { state } = play(s, [gust(1, 3)]);
    expect(unit(state, 'A')).toBeUndefined();
    expect(unit(state, 'hesper')).toMatchObject({ x: 3, y: 3, hp: 2 });
  });

  it('a slam into a house hits the house', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'ggghgg', 'gggggg', 'gggggg'];
    const s = setup([osric(0, 3), hesper(5, 5), wren(5, 0), foe('A', 'beetle', 1, 3)], { rows });
    const { state, events } = play(s, [gust(1, 3)]);
    expect(unit(state, 'A')).toBeUndefined();
    expect(events.some((e) => e.type === 'houseHit')).toBe(true);
    expect(state.battle!.glass).toBe(6);
  });

  it('a chasm on the way: it falls', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'ggcggg', 'gggggg', 'gggggg'];
    const s = setup([osric(0, 3), hesper(5, 5), wren(5, 0), foe('A', 'beetle', 1, 3)], { rows });
    const { state, events } = play(s, [gust(1, 3)]);
    expect(unit(state, 'A')).toBeUndefined();
    expect(events.some((e) => e.type === 'fall')).toBe(true);
  });

  it('a braced Shellback takes the slam where it stands (armor applies)', () => {
    const s = setup([osric(0, 3), hesper(5, 5), wren(5, 0), foe('S', 'shellback', 2, 3)]);
    const { state, events } = play(s, [gust(2, 3)]);
    expect(events.some((e) => e.type === 'pushResisted')).toBe(true);
    // depth18: armor 2, so the slam's 3 does 1.
    expect(unit(state, 'S')).toMatchObject({ x: 2, y: 3, hp: 2 });
  });

  it('Headwind: the slam hits 4, and a Shellback slammed in place still stands (depth18)', () => {
    const s = setup([osric(0, 3), hesper(5, 5), wren(5, 0), foe('S', 'shellback', 2, 3)], {
      upgrades: ['headwind'],
    });
    expect(unit(play(s, [gust(2, 3)]).state, 'S')).toMatchObject({ hp: 1 });
  });

  it('depth18: frozen first, one Gust shatters a Shellback (ice cracks the shell)', () => {
    const s = setup([osric(0, 3), hesper(2, 0), wren(5, 0), foe('S', 'shellback', 2, 3)]);
    const { state, events } = play(s, [
      { type: 'ability', unit: 'hesper', ability: 'rime', x: 2, y: 3 },
      gust(2, 3),
    ]);
    expect(unit(state, 'S')).toBeUndefined();
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'S', mods: ['shatter'] }),
    );
  });

  it('a wright is only nudged one tile, unhurt', () => {
    const s = setup([osric(0, 3), hesper(1, 3), wren(5, 0), foe('A', 'beetle', 5, 5)]);
    const { state } = play(s, [gust(1, 3)]);
    expect(unit(state, 'hesper')).toMatchObject({ x: 2, y: 3, hp: 3 });
  });

  it('the preview equals the result', () => {
    const s = setup([
      osric(0, 3),
      hesper(5, 5),
      wren(5, 0),
      foe('A', 'beetle', 1, 3),
      foe('B', 'beetle', 4, 3),
    ]);
    const p = rules.previewAction(s, gust(1, 3));
    const r = rules.applyAction(s, gust(1, 3));
    expect(p.events).toEqual(r.events);
    expect(p.state).toEqual(r.state);
  });
});

describe('kit17 Rime: freeze the first unit in line (R-4.4k)', () => {
  it('targets the first unit up to 4 away, hero or Drowned; water does not block', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'gwgggg', 'gggggg', 'gggggg'];
    const s = setup(
      [hesper(0, 3), wren(2, 3), osric(5, 5), foe('A', 'beetle', 4, 3), foe('Z', 'beetle', 0, 0)],
      { rows },
    );
    expect(targets(s, 'hesper', rime(0, 0) as Action & { type: 'ability' })).toEqual([
      '0,0',
      '2,3',
    ]);
  });

  it('a Drowned takes 2 and stays frozen; it skips its attack; the next hit shatters it', () => {
    const s = setup([hesper(0, 3), wren(5, 0), osric(2, 0), foe('B', 'spitter', 2, 3, 5)]);
    const { state, events } = play(s, [rime(2, 3)]);
    expect(events.find((e) => e.type === 'damage')).toMatchObject({
      unit: 'B',
      amount: 2,
      mods: [],
    });
    expect(unit(state, 'B')).toMatchObject({ hp: 3, frozen: true });
    const slam = play(state, [gust(2, 3)]).events.filter(
      (e) => e.type === 'damage' && e.unit === 'B',
    )[0];
    expect(slam).toMatchObject({ amount: 5, mods: ['shatter'] });
  });

  it('a hero is frozen, shielded and done for the turn', () => {
    const s = setup([hesper(0, 3), wren(2, 3), osric(5, 5), foe('Z', 'beetle', 5, 0)]);
    const { state, events } = play(s, [rime(2, 3)]);
    expect(events.some((e) => e.type === 'damage')).toBe(false);
    expect(unit(state, 'wren')).toMatchObject({ frozen: true, acted: true, hp: 3 });
  });

  it('a boss is never a target, except the Anchor', () => {
    const s = setup([hesper(0, 3), wren(5, 0), osric(5, 5), foe('D', 'dredger', 2, 3)]);
    expect(targets(s, 'hesper', rime(0, 0) as Action & { type: 'ability' })).toEqual([]);
  });

  it('Glacier: the next unit behind the target freezes too (a Drowned takes 1)', () => {
    const s = setup(
      [
        hesper(0, 3),
        wren(5, 0),
        osric(5, 5),
        foe('A', 'beetle', 1, 3),
        foe('B', 'beetle', 3, 3),
        foe('C', 'beetle', 4, 3),
      ],
      { upgrades: ['glacier'] },
    );
    const { state } = play(s, [rime(1, 3)]);
    expect(unit(state, 'A')).toMatchObject({ frozen: true, hp: 1 });
    expect(unit(state, 'B')).toMatchObject({ frozen: true, hp: 2 });
    expect(unit(state, 'C')).toMatchObject({ frozen: false, hp: 3 });
  });

  it('Splinter: the shatter on a frozen Drowned hits its neighbours', () => {
    const s = setup(
      [
        hesper(0, 3),
        wren(2, 0),
        osric(5, 5),
        foe('A', 'spitter', 2, 3, 5),
        foe('N', 'beetle', 3, 3),
      ],
      { upgrades: ['splinter'] },
    );
    const bolt: Action = { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 3 };
    expect(unit(play(s, [rime(2, 3), bolt]).state, 'N')).toMatchObject({ hp: 2 });
  });
});

describe('kit17 Bolt shock (R-0.4)', () => {
  // A river along row 3: Wren on the bank bolts the water; Osric and a beetle stand in it.
  const RIVER = ['gggggg', 'gggggg', 'gggggg', 'wwwwww', 'gggggg', 'gggggg'];
  const bolt: Action = { type: 'ability', unit: 'wren', ability: 'bolt', x: 1, y: 3 };

  it('other heroes in the chain take 1; Wren takes nothing from her own Bolt', () => {
    const s = setup([wren(1, 0), osric(3, 3), hesper(5, 5), foe('B', 'beetle', 5, 3)], {
      rows: RIVER,
    });
    const { state, events } = play(s, [bolt]);
    expect(events.find((e) => e.type === 'damage' && e.unit === 'osric')).toMatchObject({
      amount: 1,
    });
    expect(unit(state, 'osric')!.hp).toBe(unit(s, 'osric')!.hp - 1);
    expect(unit(state, 'B')?.hp ?? 0).toBeLessThan(3); // the chain reached it
  });

  it('a hero frozen by Rime takes 0 and blocks the chain', () => {
    const s = setup([wren(1, 0), osric(3, 3), hesper(3, 0), foe('B', 'beetle', 5, 3)], {
      rows: RIVER,
    });
    const { state } = play(s, [rime(3, 3), bolt]);
    expect(unit(state, 'osric')).toMatchObject({ hp: unit(s, 'osric')!.hp, frozen: true });
    expect(unit(state, 'B')!.hp).toBe(3); // the chain stopped at the frozen Osric
  });
});

describe('unlocks21 extra upgrades (R-4.5)', () => {
  const RIVER = ['gggggg', 'gggggg', 'gggggg', 'wwwwww', 'gggggg', 'gggggg'];
  const bolt: Action = { type: 'ability', unit: 'wren', ability: 'bolt', x: 1, y: 3 };

  it('Insulated: the Bolt shocks no other hero, the chain still reaches the Drowned', () => {
    const s = setup([wren(1, 0), osric(3, 3), hesper(5, 5), foe('B', 'beetle', 5, 3)], {
      rows: RIVER,
      upgrades: ['insulate'],
    });
    const { state, events } = play(s, [bolt]);
    const hurt = events.filter((e) => e.type === 'damage' && e.unit === 'osric');
    expect(hurt.every((e) => e.type === 'damage' && e.amount === 0)).toBe(true);
    expect(unit(state, 'osric')!.hp).toBe(unit(s, 'osric')!.hp);
    expect(unit(state, 'B')?.hp ?? 0).toBeLessThan(3);
  });

  it('Gale: Gust reaches one tile further (4 in kit11), and only with it', () => {
    const units = [osric(0, 3), hesper(5, 5), wren(5, 0), foe('A', 'beetle', 4, 3)];
    const g = gust(0, 0) as Action & { type: 'ability' };
    expect(targets(setup(units), 'osric', g)).toEqual([]);
    expect(targets(setup(units, { upgrades: ['gale'] }), 'osric', g)).toEqual(['4,3']);
  });

  it('Hoarfrost: the Rime lance hits for 1 more', () => {
    const base = [hesper(0, 3), wren(5, 0), osric(5, 5), foe('A', 'spitter', 2, 3, 5)];
    const plain = play(setup(base), [rime(2, 3)]).state;
    const frost = play(setup(base, { upgrades: ['hoarfrost'] }), [rime(2, 3)]).state;
    expect(unit(frost, 'A')!.hp).toBe(unit(plain, 'A')!.hp - 1);
  });
});
