// @vitest-environment happy-dom
/**
 * label10 (critic9 P0/P1): a Drowned's death word names what killed it, from the rules' own
 * events (not hand-made ones): Rime's bite FROZEN!, Gust's blow BLOWN AWAY!, a push into a chasm
 * FELL!, a killing bump SMASHED! (no BUMP! beside it), Bolt SHOCKED!, a frozen unit broken
 * SHATTERED!, and only a death in the water SUNK!. COMBO! is the player's alone: never on the
 * Drowned's own turn.
 */
import { describe, expect, it } from 'vitest';
import { rules } from '../rules/test/scenario';
import type { Action, BattleSetup, GameEvent, GameState, Intent } from '../rules/types';
import { groupEvents } from '../scenes/event-queue';
import { Floaters } from './floaters';
import { BoardModel } from './model';
import { Playback } from './playback';

type U = { id: string; def: string; x: number; y: number; hp?: number; intent?: Intent | null };

function start(rows: string[], units: U[]): GameState {
  const setup: BattleSetup = {
    map: {
      id: 'label10',
      name: 'label10',
      region: 'situations',
      kind: 'battle',
      rows,
      deploy: [],
      spawnZone: [],
      units: [],
      spawnSchedule: [0, 0, 0, 0, 0],
      turnLimit: 5,
    },
    seed: 'label10',
    glass: 7,
    glassMax: 7,
    upgrades: [],
    deck: [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: {
      turn: 1,
      units,
      spawns: [],
      card: { kind: 'calm', wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 },
    },
  };
  return { version: 1, run: null, battle: rules.newBattle(setup) };
}

/**
 * Play `actions` from `s0` through the real board playback and juice layer, beat by beat as the
 * event queue does; returns every word that showed (in order of first sight) and the events.
 */
function play(s0: GameState, actions: Action[]): { words: string[]; events: GameEvent[] } {
  const m = new BoardModel();
  m.sync(s0.battle);
  const parent = document.createElement('div');
  const juice = new Floaters(parent, (x, y, h, out) => {
    out.px = 200 + (x - y) * 40;
    out.py = 400 + (x + y) * 22 - h * 36;
    return true;
  });
  const pb = new Playback(m);
  pb.juice = juice;
  pb.synced('player', true);
  const words: string[] = [];
  const events: GameEvent[] = [];
  let s = s0;
  const see = () => {
    for (const el of parent.querySelectorAll<HTMLElement>('.sw-pop')) {
      const w = el.textContent ?? '';
      if (!el.hidden && w && !words.includes(w)) words.push(w);
    }
  };
  for (const a of actions) {
    const r = rules.applyAction(s, a);
    s = r.state;
    events.push(...r.events);
    for (const g of groupEvents(r.events)) {
      const d = pb.play(g, s);
      for (let t = 0; t < Math.max(d, 0.05); t += 1 / 60) {
        pb.update(1 / 60);
        juice.update(1 / 60);
        juice.frame();
        see();
      }
    }
    m.sync(s.battle);
    pb.synced(s.battle?.phase ?? 'player', false);
  }
  // Let the queued words take their turns on the stage.
  for (let t = 0; t < 6; t += 1 / 60) {
    juice.update(1 / 60);
    juice.frame();
    see();
  }
  return { words, events };
}

const ab = (unit: string, ability: string, x: number, y: number): Action =>
  ({ type: 'ability', unit, ability, x, y }) as Action;

const G5 = ['ggggg', 'ggggg', 'ggggg', 'ggggg', 'ggggg'];
const DEATH_WORDS = [
  'SUNK!',
  'FELL!',
  'OFF THE EDGE!',
  'SHOCKED!',
  'FROZEN!',
  'BLOWN AWAY!',
  'SMASHED!',
  'SHATTERED!',
  'SWALLOWED!',
];
const deathWords = (w: string[]) => w.filter((x) => DEATH_WORDS.includes(x));

describe('label10: a death word names its cause (rules events)', () => {
  it('Rime kills on dry grass: FROZEN!', () => {
    const s = start(G5, [
      { id: 'hesper', def: 'hesper', x: 0, y: 0 },
      { id: 'B', def: 'beetle', x: 0, y: 2, hp: 2 },
    ]);
    const { words, events } = play(s, [ab('hesper', 'rime', 0, 2)]);
    expect(events.some((e) => e.type === 'death' && e.unit === 'B')).toBe(true);
    expect(deathWords(words)).toEqual(['FROZEN!']);
  });

  it("Gust's blow kills on grass: BLOWN AWAY!", () => {
    const s = start(G5, [
      { id: 'osric', def: 'osric', x: 0, y: 0 },
      { id: 'B', def: 'beetle', x: 1, y: 0, hp: 1 },
    ]);
    const { words, events } = play(s, [ab('osric', 'gust', 1, 0)]);
    expect(events.some((e) => e.type === 'death' && e.unit === 'B')).toBe(true);
    expect(deathWords(words)).toEqual(['BLOWN AWAY!']);
  });

  it('a Gust push into a chasm: OFF THE EDGE! (the first of a battle: hook28; FELL! after)', () => {
    const s = start(
      ['ggcgg', 'ggggg', 'ggggg', 'ggggg', 'ggggg'],
      [
        { id: 'osric', def: 'osric', x: 0, y: 0 },
        { id: 'B', def: 'beetle', x: 1, y: 0, hp: 3 },
      ],
    );
    const { words, events } = play(s, [ab('osric', 'gust', 1, 0)]);
    const types = events.map((e) => e.type);
    expect(types).toContain('fall');
    expect(deathWords(words)).toEqual(['OFF THE EDGE!']);
  });

  it('a Gust push into a rock that kills: SMASHED!, and no BUMP! beside it', () => {
    const s = start(
      ['ggrgg', 'ggggg', 'ggggg', 'ggggg', 'ggggg'],
      [
        { id: 'osric', def: 'osric', x: 0, y: 0 },
        { id: 'B', def: 'beetle', x: 1, y: 0, hp: 3 },
      ],
    );
    const { words, events } = play(s, [ab('osric', 'gust', 1, 0)]);
    expect(events.some((e) => e.type === 'bump')).toBe(true);
    expect(events.some((e) => e.type === 'death' && e.unit === 'B')).toBe(true);
    expect(deathWords(words)).toEqual(['SMASHED!']);
    expect(words).not.toContain('BUMP!');
  });

  // fx11: kit11's Gust is a hurl: a slam that kills nobody says SLAMMED! (BUMP! is the plain
  // shove's word).
  it('a hurl that slams into a rock and kills nobody says SLAMMED!', () => {
    const s = start(
      ['ggrgg', 'ggggg', 'ggggg', 'ggggg', 'ggggg'],
      [
        { id: 'osric', def: 'osric', x: 0, y: 0 },
        { id: 'hesper', def: 'hesper', x: 1, y: 0 },
        { id: 'B', def: 'beetle', x: 4, y: 4 },
      ],
    );
    const { words, events } = play(s, [ab('osric', 'gust', 1, 0)]);
    expect(events.some((e) => e.type === 'bump')).toBe(true);
    expect(events.some((e) => e.type === 'death')).toBe(false);
    expect(words).toContain('SLAMMED!');
  });

  it('Bolt: SHOCKED!; Rime then Bolt: SHATTERED!', () => {
    const zap = play(
      start(G5, [
        { id: 'wren', def: 'wren', x: 0, y: 0 },
        { id: 'B', def: 'beetle', x: 0, y: 2, hp: 2 },
      ]),
      [ab('wren', 'bolt', 0, 2)],
    );
    expect(deathWords(zap.words)).toEqual(['SHOCKED!']);
    const shatter = play(
      start(G5, [
        { id: 'wren', def: 'wren', x: 4, y: 2 },
        { id: 'hesper', def: 'hesper', x: 0, y: 0 },
        { id: 'B', def: 'beetle', x: 0, y: 2, hp: 3 },
      ]),
      [ab('hesper', 'rime', 0, 2), ab('wren', 'bolt', 0, 2)],
    );
    expect(shatter.events.some((e) => e.type === 'thaw' && e.cause === 'shatter')).toBe(true);
    expect(deathWords(shatter.words)).toEqual(['SHATTERED!']);
  });

  it("a Drowned killed by its own kind's claws on the Drowned turn: no COMBO!", () => {
    const s = start(G5, [
      { id: 'wren', def: 'wren', x: 4, y: 4 },
      { id: 'A', def: 'beetle', x: 2, y: 2, hp: 1, intent: null },
      {
        id: 'B',
        def: 'beetle',
        x: 2,
        y: 1,
        hp: 3,
        intent: { kind: 'melee', dx: 0, dy: 1, damage: 1 },
      },
    ]);
    const { words, events } = play(s, [{ type: 'endTurn' }]);
    const hit = events.find((e) => e.type === 'damage' && e.unit === 'A');
    expect(hit && hit.type === 'damage' ? hit.source : null).toBe('attack');
    expect(words).not.toContain('DOUBLE!');
    expect(deathWords(words)).toEqual(['SMASHED!']);
  });

  it('a Drowned killed in the water: SUNK!', () => {
    const s = start(
      ['ggggg', 'ggggg', 'ggwgg', 'ggggg', 'ggggg'],
      [
        { id: 'wren', def: 'wren', x: 4, y: 4 },
        { id: 'A', def: 'beetle', x: 2, y: 2, hp: 1, intent: null },
        {
          id: 'B',
          def: 'beetle',
          x: 2,
          y: 1,
          hp: 3,
          intent: { kind: 'melee', dx: 0, dy: 1, damage: 1 },
        },
      ],
    );
    const { words } = play(s, [{ type: 'endTurn' }]);
    expect(deathWords(words)).toEqual(['SUNK!']);
  });

  it('a Bolt chain that kills two still escalates to COMBO! (the player’s own action)', () => {
    const s = start(
      ['ggggg', 'gwwwg', 'ggggg', 'ggggg', 'ggggg'],
      [
        { id: 'wren', def: 'wren', x: 1, y: 4 },
        { id: 'A', def: 'beetle', x: 1, y: 1, hp: 1 },
        { id: 'B', def: 'beetle', x: 3, y: 1, hp: 1 },
      ],
    );
    const { words, events } = play(s, [ab('wren', 'bolt', 1, 1)]);
    const deaths = events.filter((e) => e.type === 'death').length;
    expect(deaths).toBe(2);
    expect(words).toContain('DOUBLE!');
  });
});
