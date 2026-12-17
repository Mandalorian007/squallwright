import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import {
  isRetryRecord,
  type RetryRecord,
  retryOffer,
  retryStoreOptions,
  retryUsed,
  spendRetry,
} from './retry';

const open = (storage = new MemoryStorage()) =>
  createSaveStore<RetryRecord>({ ...retryStoreOptions(), storage });

describe('try this battle again (D-030a)', () => {
  it('offers a retry only on a run battle 1: always for the tutorial, once otherwise', () => {
    expect(retryOffer({ teaches: true, runBattleOne: true, used: false })).toBe('tutorial');
    expect(retryOffer({ teaches: true, runBattleOne: true, used: true })).toBe('tutorial');
    expect(retryOffer({ teaches: false, runBattleOne: true, used: false })).toBe('once');
    expect(retryOffer({ teaches: false, runBattleOne: true, used: true })).toBeNull();
    expect(retryOffer({ teaches: true, runBattleOne: false, used: false })).toBeNull();
    expect(retryOffer({ teaches: false, runBattleOne: false, used: false })).toBeNull();
  });

  it('remembers a spent retry per run, through the engine save store', () => {
    const storage = new MemoryStorage();
    const store = open(storage);
    expect(retryUsed(store, 'run-a')).toBe(false);
    spendRetry(store, 'run-a');
    spendRetry(store, 'run-a');
    expect(retryUsed(store, 'run-a')).toBe(true);
    expect(retryUsed(store, 'run-b')).toBe(false);
    // A reload (a new store on the same storage) cannot win it back.
    expect(retryUsed(open(storage), 'run-a')).toBe(true);
    expect((open(storage).get() as RetryRecord).used).toEqual(['run-a']);
  });

  it('keeps the last runs only, and shrugs off no store or a bad save', () => {
    const store = open();
    for (let i = 0; i < 20; i++) spendRetry(store, `run-${i}`);
    const used = (store.get() as RetryRecord).used;
    expect(used).toHaveLength(16);
    expect(used[0]).toBe('run-4');
    expect(retryUsed(store, 'run-19')).toBe(true);
    expect(retryUsed(null, 'run-a')).toBe(false);
    expect(() => spendRetry(null, 'run-a')).not.toThrow();
    const bad = { get: () => ({ version: 9 }), set: () => true };
    expect(retryUsed(bad, 'x')).toBe(false);
    expect(isRetryRecord({ version: 1, used: ['a'] })).toBe(true);
    expect(isRetryRecord({ version: 1, used: [1] })).toBe(false);
    expect(isRetryRecord(null)).toBe(false);
  });
});
