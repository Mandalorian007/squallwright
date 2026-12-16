import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it, vi } from 'vitest';
import { createController } from './controller';
import { createFakeRules, fakeBattleState } from './fake-rules';
import { createRunSave, discard, type ResumeMiss, resume, writeSave } from './save';

const KEY = 'thunderclap:squallwright:run';
const open = (storage: MemoryStorage) =>
  createRunSave({ storage, debounceMs: 0, autoFlush: false });
const envelope = (d: unknown, v = 1) => JSON.stringify({ v, t: 0, d });
const state = () => fakeBattleState(createFakeRules(), 'save');

describe('resume', () => {
  it('finds nothing in a fresh slot', () => {
    const misses: ResumeMiss[] = [];
    expect(resume(open(new MemoryStorage()), { onMiss: (m) => misses.push(m) })).toBeNull();
    expect(misses).toEqual(['none']);
  });

  it('round-trips a state, as a copy', () => {
    const storage = new MemoryStorage();
    const save = open(storage);
    const s = state();
    expect(writeSave(save, s)).toBe(true);
    save.flush();
    const back = resume(open(storage));
    expect(back).toEqual(s);
    expect(back).not.toBe(s);
  });

  it('discards a save of another version with a dev warning, never a throw', () => {
    for (const d of [
      { version: 2, state: state() },
      { version: 0, state: state() },
      { version: 1, state: { ...state(), version: 2 } },
    ]) {
      const storage = new MemoryStorage();
      storage.setItem(KEY, envelope(d));
      const warn = vi.fn();
      const misses: ResumeMiss[] = [];
      const save = open(storage);
      expect(resume(save, { warn, onMiss: (m) => misses.push(m) })).toBeNull();
      expect(warn).toHaveBeenCalledOnce();
      expect(warn.mock.calls[0]?.[0]).toMatch(/discarded/);
      expect(misses).toEqual(['version']);
      // The slot is cleared: the next resume is a clean 'none'.
      expect(resume(open(storage), { warn })).toBeNull();
      expect(warn).toHaveBeenCalledOnce();
    }
  });

  it('discards a payload that is not a game state', () => {
    for (const bad of [
      { version: 1, state: { version: 1 } },
      { version: 1, state: { version: 1, run: null, battle: null } },
      { version: 1, state: { version: 1, run: null, battle: { tiles: 3 } } },
    ]) {
      const storage = new MemoryStorage();
      storage.setItem(KEY, envelope(bad));
      const warn = vi.fn();
      const misses: ResumeMiss[] = [];
      expect(resume(open(storage), { warn, onMiss: (m) => misses.push(m) })).toBeNull();
      expect(misses).toEqual(['invalid']);
      expect(warn).toHaveBeenCalledOnce();
    }
  });

  it('survives corrupt JSON, a foreign payload, a newer envelope and storage that throws', () => {
    const cases = [
      '{not json',
      envelope('a string'),
      envelope({ nope: true }),
      envelope({ version: 1, state: state() }, 99),
    ];
    for (const raw of cases) {
      const storage = new MemoryStorage();
      storage.setItem(KEY, raw);
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(resume(open(storage), { warn: () => {} })).toBeNull();
      spy.mockRestore();
    }
    const throwing = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
      removeItem() {},
      length: 0,
      key: () => null,
    };
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const save = createRunSave({ storage: throwing, debounceMs: 0, autoFlush: false });
    expect(resume(save, { warn: () => {} })).toBeNull();
    // And a controller on it plays on, in memory.
    const rules = createFakeRules();
    const ctl = createController(rules, { save, initial: state(), warn: () => {} });
    expect(() => ctl.dispatch({ type: 'confirmDeploy' })).not.toThrow();
    spy.mockRestore();
  });

  it('discard empties the slot', () => {
    const storage = new MemoryStorage();
    const save = open(storage);
    writeSave(save, state());
    discard(save);
    expect(resume(open(storage))).toBeNull();
  });
});
