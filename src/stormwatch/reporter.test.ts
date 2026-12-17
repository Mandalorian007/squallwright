import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules/index';
import type { BattleState, RunState } from '../rules/types';
import { firstRunBattle } from '../scenes/flow';
import { EVENT } from './payload';
import { abandoned, battleKey, createReporter, dailyKey, REPORT_KEY } from './reporter';

const content = loadContent();
const rules = createRules(content);
const start = firstRunBattle(rules, 'sw-reporter');
const run0 = start.run as RunState;
const battle = start.battle as BattleState;

const runWith = (over: Partial<RunState>): RunState => ({
  ...run0,
  ...over,
  totals: { ...run0.totals, ...(over.totals ?? {}) },
});

function harness(storage = new MemoryStorage()) {
  const sent: { type: string; payload: Record<string, unknown> }[] = [];
  let t = 1000;
  const make = () =>
    createReporter({
      sink: { emit: (type, payload) => sent.push({ type, payload }) },
      storage,
      content,
      now: () => t,
    });
  return { sent, storage, make, tick: (ms: number) => (t += ms) };
}

describe('reporter', () => {
  it('reports each event once, across reporters on the same storage', () => {
    const h = harness();
    const a = h.make();
    a.runBegun(run0);
    a.runBegun(run0);
    const key = battleKey(run0, battle);
    a.battleEnded({ key, battle, run: run0, playSeconds: 50 });
    h.make().battleEnded({ key, battle, run: run0, playSeconds: 50 });
    expect(h.sent.map((e) => e.type)).toEqual([EVENT.runBegun, EVENT.battleEnded]);
    expect(h.sent[0].payload).toEqual({});
    expect(h.sent[1].payload).toMatchObject({ region: battle.regionId, play_seconds: 50 });
    expect(h.storage.getItem(REPORT_KEY)).toContain('battle|');
  });

  it('ends a run once, with its duration and the battles played', () => {
    const h = harness();
    const r = h.make();
    r.runBegun(run0);
    r.battleEnded({ key: 'a', battle, run: run0, playSeconds: 300 });
    r.battleEnded({ key: 'b', battle, run: run0, playSeconds: 320.9 });
    h.tick(900_000);
    r.runEnded(runWith({ stage: 'battle' }));
    expect(h.sent.filter((e) => e.type === EVENT.runEnded)).toHaveLength(0);
    const won = runWith({
      stage: 'won',
      regionsDone: ['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay'],
    });
    h.make().runEnded(won);
    r.runEnded(won);
    const ends = h.sent.filter((e) => e.type === EVENT.runEnded);
    expect(ends).toHaveLength(1);
    expect(ends[0].payload).toMatchObject({
      won: true,
      regions_cleared: 4,
      duration_ms: 900_000,
      play_seconds: 620,
    });
  });

  it('counts a run abandoned after a battle won as lost, at the next run', () => {
    const h = harness();
    const r = h.make();
    r.runBegun(run0);
    const old = runWith({ stage: 'reward', totals: { ...run0.totals, battlesWon: 1 } });
    expect(abandoned(old)).toBe(true);
    expect(abandoned(runWith({ stage: 'battle' }))).toBe(false);
    const next = runWith({ seed: 'next-seed' });
    r.runBegun(next, old);
    expect(h.sent.map((e) => e.type)).toEqual([EVENT.runBegun, EVENT.runEnded, EVENT.runBegun]);
    expect(h.sent[1].payload).toMatchObject({ won: false, battles_won: 1 });
  });

  it('reports a daily with its date and keys it by attempt', () => {
    const h = harness();
    const r = h.make();
    r.battleEnded({
      key: dailyKey('2026-12-15', 1),
      battle,
      run: null,
      playSeconds: 46,
      dailyDate: '2026-12-15',
    });
    r.battleEnded({
      key: dailyKey('2026-12-15', 1),
      battle,
      run: null,
      playSeconds: 46,
      dailyDate: '2026-12-15',
    });
    r.battleEnded({
      key: dailyKey('2026-12-15', 2),
      battle,
      run: null,
      playSeconds: 46,
      dailyDate: '2026-12-15',
    });
    expect(h.sent).toHaveLength(2);
    expect(h.sent[0].payload).toMatchObject({ daily: true, daily_date: '2026-12-15' });
  });

  it('never throws: a throwing sink and broken storage are shrugged off', () => {
    const storage = new MemoryStorage();
    storage.setItem(REPORT_KEY, '{not json');
    const r = createReporter({
      sink: {
        emit: () => {
          throw new Error('boom');
        },
      },
      storage,
      content,
      now: () => {
        throw new Error('clock');
      },
    });
    expect(() => {
      r.runBegun(run0);
      r.battleEnded({ key: 'x', battle, run: run0, playSeconds: 1 });
      r.runEnded(runWith({ stage: 'lost' }));
    }).not.toThrow();
  });
});
