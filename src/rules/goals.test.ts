// battles13: waves (the shore is clear only once every wave has come), Easy, and the goal stars.

import { describe, expect, it } from 'vitest';
import {
  battleAim,
  battleGoals,
  battleStars,
  bonusStarAt,
  easyStart,
  starsInReach,
  starTurnOf,
} from './goals';
import { createRules } from './index';
import { lastWaveTurn, marksThisTurn, wavesLeft } from './state';
import { TEST_CONTENT } from './test/content';
import type { BattleSetup, BattleState, GameState, MapDef, SpawnMark } from './types';

const rules = createRules(TEST_CONTENT);

type Goalish = Parameters<typeof battleGoals>[0] & Pick<BattleState, 'spawns'>;
function b(o: Partial<Goalish> = {}): Goalish {
  return {
    kind: 'battle',
    turn: 1,
    turnLimit: 4,
    phase: 'player',
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    spawnSchedule: [1, 2, 0],
    spawns: [],
    ...o,
  };
}
const mark: SpawnMark = { x: 0, y: 0, def: 'beetle', hidden: false };

describe('waves', () => {
  it('counts the marked wave and the turns still to bring one (never the final turn)', () => {
    expect(wavesLeft(b({ phase: 'deploy' }))).toBe(2);
    expect(wavesLeft(b({ turn: 1, spawns: [mark] }))).toBe(2);
    expect(wavesLeft(b({ turn: 2, spawns: [mark, mark] }))).toBe(1);
    expect(wavesLeft(b({ turn: 2 }))).toBe(0);
    expect(wavesLeft(b({ turn: 3 }))).toBe(0);
    // A schedule entry on the final turn is never placed, so it is no wave.
    expect(wavesLeft(b({ turn: 3, spawnSchedule: [0, 0, 0, 1] }))).toBe(0);
  });

  it('boss and final battles have no waves to wait for (the boss decides)', () => {
    expect(wavesLeft(b({ kind: 'boss', turnLimit: 0, spawnSchedule: [1] }))).toBe(0);
    expect(lastWaveTurn(b({ kind: 'boss', turnLimit: 0, spawnSchedule: [1] }))).toBe(0);
  });

  it('Easy halves every wave, rounded down', () => {
    const s = b({ easy: true });
    expect([1, 2, 3].map((turn) => marksThisTurn({ ...s, turn }))).toEqual([0, 1, 0]);
    expect(lastWaveTurn(s)).toBe(2);
    expect(lastWaveTurn(b({ easy: true, spawnSchedule: [1, 1, 0] }))).toBe(0);
    expect(wavesLeft(b({ easy: true, spawnSchedule: [1, 1, 0], phase: 'deploy' }))).toBe(0);
  });

  it('the aim reads "Hold the shore" while a wave is coming, then "Clear the shore"', () => {
    expect(battleAim(b({ turn: 1, spawns: [mark] }))).toBe('Hold the shore');
    expect(battleAim(b({ turn: 3 }))).toBe('Clear the shore');
    expect(battleAim(b({ kind: 'boss', turnLimit: 0 }))).toBe('Sink the boss');
  });
});

describe('goals and stars', () => {
  it('a regular battle: no house hit, and win by the turn before the limit', () => {
    expect(starTurnOf(b())).toBe(3);
    expect(battleGoals(b()).map((g) => [g.text, g.state])).toEqual([
      ['No house hit', 'open'],
      ['Win by turn 3', 'open'],
    ]);
    // A map's own star turn wins, but never before the last wave can be sunk.
    expect(starTurnOf(b({ starTurn: 2 }))).toBe(3);
    expect(starTurnOf(b({ starTurn: 2, spawnSchedule: [1, 0, 0] }))).toBe(2);
  });

  it('fix26a (#4): the bonus star is the last lit one, only when the bonus was met', () => {
    const hit = { ...b().stats, housesHit: 1 };
    const quick = { kind: 'quick' as const, turn: 3, count: 0 };
    expect(bonusStarAt(b({ phase: 'won', turn: 3, bonus: quick }))).toBe(2);
    expect(bonusStarAt(b({ phase: 'won', turn: 3, bonus: quick, stats: hit }))).toBe(1);
    expect(bonusStarAt(b({ phase: 'won', turn: 4, bonus: quick }))).toBeNull();
    expect(bonusStarAt(b({ phase: 'player', turn: 2, bonus: quick }))).toBeNull();
    expect(bonusStarAt(b({ phase: 'won', turn: 3 }))).toBeNull();
    const drop = { kind: 'fallKill' as const, n: 1, count: 1, done: true as const };
    expect(bonusStarAt(b({ phase: 'won', turn: 9, bonus: drop }))).toBe(2);
    expect(bonusStarAt(b({ phase: 'won', turn: 9, bonus: drop, stats: hit }))).toBe(1);
  });

  it('a win earns 1 star plus 1 per goal met', () => {
    expect(battleStars(b({ phase: 'won', turn: 3 }))).toBe(3);
    expect(battleStars(b({ phase: 'won', turn: 4 }))).toBe(2);
    const hit = { kills: 0, housesHit: 1, wrightDamage: 0, wrightsDown: 0 };
    expect(battleStars(b({ phase: 'won', turn: 3, stats: hit }))).toBe(2);
    expect(battleStars(b({ phase: 'won', turn: 4, stats: hit }))).toBe(1);
    expect(battleStars(b({ phase: 'lost', turn: 2 }))).toBe(0);
  });

  it('a boss battle: no house hit and no hero down', () => {
    const down = { kills: 0, housesHit: 0, wrightDamage: 3, wrightsDown: 1 };
    const boss = b({ kind: 'boss', turnLimit: 0, turn: 9, phase: 'won', stats: down });
    expect(battleGoals(boss).map((g) => [g.id, g.state])).toEqual([
      ['houses', 'met'],
      ['heroes', 'missed'],
    ]);
    expect(battleStars(boss)).toBe(2);
  });

  it('the stars in reach drop as goals are missed', () => {
    expect(starsInReach(b({ turn: 2 }))).toBe(3);
    expect(starsInReach(b({ turn: 4 }))).toBe(2);
    const hit = { kills: 0, housesHit: 2, wrightDamage: 0, wrightsDown: 0 };
    expect(starsInReach(b({ turn: 4, stats: hit }))).toBe(1);
  });
});

describe('a wave battle through the rules', () => {
  const map: MapDef = {
    id: 'test-waves',
    name: 'Test waves',
    region: 'test-fens',
    kind: 'battle',
    rows: ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'],
    deploy: [],
    spawnZone: [{ x: 5, y: 0 }],
    units: [],
    spawnSchedule: [1, 0, 0],
    turnLimit: 4,
  };
  function start(spawns: SpawnMark[]): GameState {
    const s: BattleSetup = {
      map,
      seed: 'waves-test',
      glass: 7,
      glassMax: 7,
      upgrades: [],
      deck: [{ kind: 'calm', count: 4 }],
      enemyPool: [{ def: 'beetle', weight: 1 }],
      start: {
        turn: 1,
        units: [
          { id: 'wren', def: 'wren', x: 2, y: 0 },
          { id: 'osric', def: 'osric', x: 0, y: 5 },
          { id: 'hesper', def: 'hesper', x: 1, y: 5 },
          { id: 'B', def: 'beetle', x: 2, y: 3, hp: 2, intent: null },
        ],
        spawns,
        card: { kind: 'calm', wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 },
      },
    };
    return { version: 1, run: null, battle: rules.newBattle(s) };
  }
  const shot = { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 3 } as const;

  it('the marked wave surfaces, the forecast says so, and sinking it wins on turn 2', () => {
    const g0 = start([{ x: 5, y: 0, def: 'beetle', hidden: false }]);
    const g1 = rules.applyAction(g0, shot);
    expect(g1.state.battle!.result).toBeNull();
    expect(battleAim(g1.state.battle!)).toBe('Hold the shore');
    // The board's forecast of End turn is exactly what End turn does.
    const fc = rules.forecastTurn(g1.state).events;
    const end = rules.applyAction(g1.state, { type: 'endTurn' });
    expect(fc.some((e) => e.type === 'surface')).toBe(true);
    expect(end.events.slice(0, fc.length)).toEqual(fc);
    const b2 = end.state.battle!;
    expect(b2.turn).toBe(2);
    expect(battleAim(b2)).toBe('Clear the shore');
    const foe = b2.units.find((u) => u.side === 'drowned')!;
    expect(foe).toBeDefined();
    expect(b2.result).toBeNull();
  });

  it('with no wave marked or to come, the last kill wins at once', () => {
    const g = start([]);
    const after = rules.applyAction({ ...g, battle: { ...g.battle!, turn: 2 } }, shot);
    expect(after.state.battle!.result).toEqual({ outcome: 'won', reason: 'shoreCleared' });
    expect(battleStars(after.state.battle!)).toBe(3);
  });

  it('Easy (after a loss) trims the marked wave and halves the rest; the retry wins with no wave', () => {
    const g0 = start([{ x: 5, y: 0, def: 'beetle', hidden: false }]);
    const easy = easyStart(g0.battle!);
    expect(easy.easy).toBe(true);
    expect(easy.spawns).toEqual([]);
    expect(g0.battle!.spawns).toHaveLength(1); // pure: the start it came from is untouched
    expect(easyStart(easy)).toBe(easy);
    // With the only wave gone, sinking the last Drowned wins on the spot.
    const r = rules.applyAction({ ...g0, battle: easy }, shot);
    expect(r.state.battle!.result?.reason).toBe('shoreCleared');
  });
});
