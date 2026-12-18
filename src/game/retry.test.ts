import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../rules/types';
import {
  battleKey,
  forgetStart,
  isRetryRecord,
  keepStart,
  type RetryRecord,
  retryOffer,
  retryStoreOptions,
  startOf,
} from './retry';

const open = (storage = new MemoryStorage()) =>
  createSaveStore<RetryRecord>({ ...retryStoreOptions(), storage });

/** A stand-in run battle: only the fields `battleKey` reads, plus a marker. */
const at = (seed: string, region: string, index: number, glass: number) =>
  ({
    version: 1,
    run: { seed, region, battleIndex: index, glass },
    battle: { glass },
  }) as unknown as GameState;

describe('try again (D-032)', () => {
  it('offers a retry on every hand-played run battle; the tutorial keeps its own', () => {
    expect(retryOffer({ teaches: true, runBattle: true })).toBe('tutorial');
    expect(retryOffer({ teaches: false, runBattle: true })).toBe('always');
    expect(retryOffer({ teaches: true, runBattle: false })).toBeNull();
    expect(retryOffer({ teaches: false, runBattle: false })).toBeNull();
  });

  it("keeps a battle's first start through re-entries, and a new battle replaces it", () => {
    const storage = new MemoryStorage();
    const store = open(storage);
    const first = at('run-a', 'reedwater', 0, 10);
    expect(battleKey(first)).toBe('run-a/reedwater/0');
    keepStart(store, first);
    // A reload mid-battle re-enters with less glass: the first start stands.
    keepStart(open(storage), at('run-a', 'reedwater', 0, 4));
    expect(startOf(open(storage), at('run-a', 'reedwater', 0, 1))?.run?.glass).toBe(10);
    // The next battle is a new start.
    keepStart(store, at('run-a', 'reedwater', 1, 8));
    expect(startOf(store, first)).toBeNull();
    expect(startOf(store, at('run-a', 'reedwater', 1, 2))?.run?.glass).toBe(8);
    forgetStart(store);
    expect(startOf(store, at('run-a', 'reedwater', 1, 2))).toBeNull();
  });

  it('shrugs off no store, no run, or a bad save', () => {
    expect(() => keepStart(null, at('a', 'r', 0, 1))).not.toThrow();
    expect(startOf(null, at('a', 'r', 0, 1))).toBeNull();
    expect(battleKey({ version: 1, run: null, battle: null } as unknown as GameState)).toBeNull();
    const bad = { get: () => ({ version: 9 }), set: () => true };
    expect(startOf(bad, at('a', 'r', 0, 1))).toBeNull();
    expect(isRetryRecord({ version: 1, used: ['a'] })).toBe(true);
    expect(isRetryRecord({ version: 1, used: [], start: { key: 'k', state: {} } })).toBe(true);
    expect(isRetryRecord({ version: 1, used: [1] })).toBe(false);
    expect(isRetryRecord(null)).toBe(false);
  });
});
