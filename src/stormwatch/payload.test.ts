import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules/index';
import type { BattleState, RunState } from '../rules/types';
import { firstRunBattle } from '../scenes/flow';
import {
  battleEndedPayload,
  battleFacts,
  bossOf,
  clampInt,
  LIMITS,
  REGION_BOSSES,
  runEndedPayload,
  runFacts,
} from './payload';

const content = loadContent();
const rules = createRules(content);

const facts = {
  won: true,
  turns: 5,
  housesLost: 2,
  glassLeft: 4,
  kills: 7,
  wrightsDown: 1,
  playSeconds: 61.7,
};

describe('payload clamps', () => {
  it('floors to a non-negative integer within its limit', () => {
    expect(clampInt(3.9, 10)).toBe(3);
    expect(clampInt(-2, 10)).toBe(0);
    expect(clampInt(Number.NaN, 10)).toBe(0);
    expect(clampInt(Number.POSITIVE_INFINITY, 10)).toBe(0);
    expect(clampInt(null, 10)).toBe(0);
    expect(clampInt(500, 99)).toBe(99);
  });

  it('builds battle_ended with only the keys that apply', () => {
    expect(battleEndedPayload(facts)).toEqual({
      won: true,
      turns: 5,
      houses_lost: 2,
      glass_left: 4,
      kills: 7,
      wrights_down: 1,
      play_seconds: 61,
    });
    const big = battleEndedPayload({ ...facts, turns: 1e6, kills: 1e6, wrightsDown: 9 });
    expect(big.turns).toBe(LIMITS.turns);
    expect(big.kills).toBe(LIMITS.kills);
    expect(big.wrights_down).toBe(LIMITS.wrightsDown);
  });

  it('sends a boss only with its region, and daily_date only with daily', () => {
    expect(battleEndedPayload({ ...facts, boss: 'dredger' })).not.toHaveProperty('boss');
    const p = battleEndedPayload({ ...facts, region: 'reedwater', boss: 'dredger' });
    expect(p.region).toBe('reedwater');
    expect(p.boss).toBe('dredger');
    expect(battleEndedPayload({ ...facts, dailyDate: '15-12-2026' })).not.toHaveProperty('daily');
    const d = battleEndedPayload({ ...facts, dailyDate: '2026-12-15' });
    expect(d.daily).toBe(true);
    expect(d.daily_date).toBe('2026-12-15');
  });

  it('builds run_ended', () => {
    expect(
      runEndedPayload({
        won: true,
        regionsCleared: 9,
        battlesWon: 12,
        glassLeft: 2,
        durationMs: 1234.5,
        playSeconds: 700,
        cores: 3,
      }),
    ).toEqual({
      won: true,
      regions_cleared: 4,
      battles_won: 12,
      glass_left: 2,
      duration_ms: 1234,
      play_seconds: 700,
      cores: 3,
    });
  });
});

describe('the hub manifest ids match the content', () => {
  it('names the four story regions', () => {
    expect(Object.keys(REGION_BOSSES).sort()).toEqual(Object.keys(content.regions).sort());
    expect(Object.keys(REGION_BOSSES).sort()).toEqual(
      ['drowned-bay', 'gale-cliffs', 'reedwater', 'rime-fens'].sort(),
    );
  });

  it("pins each region's bossMap and the boss unit on it", () => {
    for (const [region, boss] of Object.entries(REGION_BOSSES)) {
      const def = content.regions[region as keyof typeof content.regions];
      const map = content.maps[def.bossMap];
      expect(map, `${region} bossMap ${def.bossMap}`).toBeTruthy();
      expect(map.region).toBe(region);
      const bossUnits = map.units.filter((u) => content.units[u.def]?.boss).map((u) => u.def);
      expect(bossUnits.length, `${region} has a boss unit`).toBeGreaterThan(0);
      expect(new Set(bossUnits)).toEqual(new Set([boss]));
      const kind = region === 'drowned-bay' ? 'final' : 'boss';
      expect(bossOf({ kind, mapId: def.bossMap }, content)).toBe(boss);
      // Never a map id, never the Engine phase.
      expect(boss).not.toBe(def.bossMap);
      expect(boss).not.toBe('engine');
    }
  });
});

describe('facts from game state', () => {
  it('reads a battle: no boss on an ordinary battle', () => {
    const s = firstRunBattle(rules, 'sw-facts');
    const b = s.battle as BattleState;
    expect(bossOf(b, content)).toBeNull();
    const p = battleEndedPayload(battleFacts(b, { playSeconds: 50 }));
    expect(p.region).toBe(b.regionId);
    expect(p.play_seconds).toBe(50);
    expect(p).not.toHaveProperty('boss');
    expect(p).not.toHaveProperty('daily');
  });

  it('reads a run', () => {
    const run = firstRunBattle(rules, 'sw-run').run as RunState;
    const f = runFacts(run, { durationMs: 10, playSeconds: 3 });
    expect(f.won).toBe(false);
    expect(f.regionsCleared).toBe(0);
  });
});
