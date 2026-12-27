// unlocks21 (D-074): star-unlocked extra upgrades join a run's pool only when the run holds them.
import { describe, expect, it } from 'vitest';
import { createRules } from './index';
import { offeredUpgrades, upgradePool } from './run';
import { TEST_CONTENT } from './test/content';

const rules = createRules(TEST_CONTENT);
const EXTRAS = ['gale', 'hoarfrost', 'insulate'] as const;

describe('extra upgrades in the run pool (unlocks21)', () => {
  it('a run without extras has no field and the base six (offers unchanged)', () => {
    const s = rules.newRun({ seed: 'u21', mode: 'standard', date: null });
    expect(s.run!.extras).toBeUndefined();
    const pool = upgradePool(TEST_CONTENT, s.run!);
    expect(pool).toHaveLength(6);
    for (const e of EXTRAS) expect(pool).not.toContain(e);
  });

  it('extras given at the start join the pool, deduped and sorted; base ids are dropped', () => {
    const s = rules.newRun({
      seed: 'u21',
      mode: 'standard',
      date: null,
      extras: ['insulate', 'hoarfrost', 'insulate', 'arc'],
    });
    expect(s.run!.extras).toEqual(['hoarfrost', 'insulate']);
    const pool = upgradePool(TEST_CONTENT, s.run!);
    expect(pool).toHaveLength(8);
    expect(pool).toContain('hoarfrost');
    expect(pool).not.toContain('gale');
  });

  it('the daily never takes extras', () => {
    const s = rules.newRun({ seed: 'd', mode: 'daily', date: '2026-12-26', extras: [...EXTRAS] });
    expect(s.run?.extras).toBeUndefined();
  });

  it('offers without extras match a run built with an empty list', () => {
    const a = rules.newRun({ seed: 'same', mode: 'standard', date: null });
    const b = rules.newRun({ seed: 'same', mode: 'standard', date: null, extras: [] });
    expect(offeredUpgrades(TEST_CONTENT, b.run!)).toEqual(offeredUpgrades(TEST_CONTENT, a.run!));
  });

  it('a run with every extra can be offered them (over many seeds)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const s = rules.newRun({ seed: `x${i}`, mode: 'standard', date: null, extras: [...EXTRAS] });
      for (const u of offeredUpgrades(TEST_CONTENT, s.run!)) seen.add(u);
    }
    for (const e of EXTRAS) expect(seen.has(e)).toBe(true);
  });
});
