// unlocks21 (D-074): earned unlocks from the star total; the slot holds the scheme and the reveal set.
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { unlockTable } from '../content/unlocks';
import { PROGRESS_SLOTS, resetProgress } from './settings';
import {
  activeScheme,
  activeTint,
  chooseScheme,
  createUnlocksSave,
  earnedSchemes,
  emptyUnlocks,
  extrasFor,
  loadUnlocks,
  markSeen,
  nextUnlock,
  readUnlocks,
  revealOf,
  UNLOCKS_SLOT,
  UNLOCKS_VERSION,
  unlockMeter,
  unlockRows,
  unseenUnlocks,
} from './unlocks';

const table = unlockTable(loadContent().upgrades);
const first = table.unlocks[0]!;
const dusk = table.unlocks.find((u) => u.scheme === 'dusk')!;
const open = (storage: MemoryStorage) =>
  createUnlocksSave({ storage, debounceMs: 0, autoFlush: false });

describe('the unlock meter (feel27)', () => {
  const steps = table.unlocks.map((u) => u.stars);

  it('counts pips from the last unlock reached to the next one', () => {
    expect(unlockMeter(table, 0)).toMatchObject({ pips: steps[0], lit: 0, fresh: 0 });
    const m = unlockMeter(table, 3, 3)!;
    expect(m).toMatchObject({ id: first.id, got: 3, need: steps[0], pips: steps[0], lit: 3 });
    expect(m.fresh).toBe(3);
    const second = unlockMeter(table, steps[0]! + 2, 1)!;
    expect(second.pips).toBe(steps[1]! - steps[0]!);
    expect(second).toMatchObject({ lit: 2, fresh: 1, need: steps[1] });
  });

  it('a win that crossed an unlock pops only its stars past it', () => {
    const m = unlockMeter(table, steps[0]! + 1, 3)!;
    expect(m).toMatchObject({ lit: 1, fresh: 1 });
    expect(unlockMeter(table, steps[0]!, 2)).toMatchObject({ lit: 0, fresh: 0 });
  });

  it('never more fresh than lit, never negative; null once everything is earned', () => {
    expect(unlockMeter(table, 2, 99)?.fresh).toBe(2);
    expect(unlockMeter(table, 2, -4)?.fresh).toBe(0);
    expect(unlockMeter(table, 2, Number.NaN)?.fresh).toBe(0);
    expect(unlockMeter(table, steps.at(-1)!)).toBeNull();
    for (let s = 0; s < steps.at(-1)!; s++) {
      const m = unlockMeter(table, s, 3)!;
      expect(m.lit).toBeGreaterThanOrEqual(0);
      expect(m.lit).toBeLessThan(m.pips);
      expect(m.need - m.got).toBe(m.pips - m.lit);
    }
  });

  it('leaves the thresholds as the table has them (D-074)', () => {
    expect(steps).toEqual([6, 15, 24, 33, 45]);
  });
});

describe('star thresholds (unlocks21)', () => {
  it('nothing at 0 stars; the first exactly at its threshold', () => {
    expect(extrasFor(table, 0)).toEqual([]);
    expect(unseenUnlocks(table, first.stars - 1, emptyUnlocks())).toEqual([]);
    expect(unseenUnlocks(table, first.stars, emptyUnlocks()).map((u) => u.id)).toEqual([first.id]);
  });

  it('every extra upgrade at the top; rows say earned or not', () => {
    expect(extrasFor(table, 999).sort()).toEqual(['gale', 'hoarfrost', 'insulate']);
    const rows = unlockRows(table, dusk.stars);
    expect(rows.filter((r) => r.earned).map((r) => r.id)).toEqual(
      table.unlocks.filter((u) => u.stars <= dusk.stars).map((u) => u.id),
    );
    expect(earnedSchemes(table, dusk.stars)).toEqual(['dusk']);
  });
});

describe('the reveal (unlocks21 polish)', () => {
  it('one at a time: the first new unlock, and a count for the rest', () => {
    expect(revealOf([])).toBeNull();
    expect(revealOf([first])).toEqual({ lead: first, more: 0 });
    const all = unseenUnlocks(table, 999, emptyUnlocks());
    expect(revealOf(all)).toEqual({ lead: first, more: all.length - 1 });
  });
});

describe('the unlocks slot (unlocks21)', () => {
  it('reveals each unlock once', () => {
    const save = open(new MemoryStorage());
    expect(unseenUnlocks(table, 999, loadUnlocks(save))).toHaveLength(table.unlocks.length);
    markSeen(save, [first.id]);
    expect(unseenUnlocks(table, 999, loadUnlocks(save)).map((u) => u.id)).not.toContain(first.id);
    markSeen(null, [first.id]); // never throws
  });

  it('keeps a scheme only once earned; an unearned choice reads as the usual colours', () => {
    const save = open(new MemoryStorage());
    chooseScheme(save, table, dusk.stars - 1, 'dusk');
    expect(loadUnlocks(save).scheme).toBeNull();
    chooseScheme(save, table, dusk.stars, 'dusk');
    expect(loadUnlocks(save).scheme).toBe('dusk');
    expect(activeTint(table, dusk.stars, loadUnlocks(save))).toEqual(table.schemes.dusk!.tint);
    // Stars reset: the choice stays stored, but nothing shows until earned again.
    expect(activeScheme(table, 0, loadUnlocks(save))).toBeNull();
    chooseScheme(save, table, dusk.stars, null);
    expect(loadUnlocks(save).scheme).toBeNull();
    chooseScheme(save, table, 999, 'nope');
    expect(loadUnlocks(save).scheme).toBeNull();
  });

  it('migrates older payloads step by step; unreadable or newer ones read empty', () => {
    const v1 = { version: 1, scheme: 'dusk', seen: ['a', 'a', 3] };
    expect(readUnlocks(v1)).toEqual({ version: UNLOCKS_VERSION, scheme: 'dusk', seen: ['a'] });
    // A hypothetical v2 adds nothing but the version: the step runs, fields survive.
    const steps = { 1: (d: ReturnType<typeof emptyUnlocks>) => ({ ...d, version: 2 }) };
    expect(readUnlocks(v1, steps, 2)).toMatchObject({ version: 2, scheme: 'dusk' });
    expect(readUnlocks(v1, {}, 2)).toEqual(emptyUnlocks()); // no step: unreadable
    expect(readUnlocks({ version: 9, scheme: 'dusk', seen: [] })).toEqual(emptyUnlocks());
    expect(readUnlocks('junk')).toEqual(emptyUnlocks());
    expect(readUnlocks({ version: 1, scheme: 4, seen: 'x' })).toEqual(emptyUnlocks());
  });

  it('is progress: Reset progress clears it', () => {
    expect(PROGRESS_SLOTS).toContain(UNLOCKS_SLOT);
    const storage = new MemoryStorage();
    const save = open(storage);
    markSeen(save, [first.id]);
    expect(storage.getItem(`thunderclap:squallwright:${UNLOCKS_SLOT}`)).not.toBeNull();
    resetProgress(storage);
    expect(storage.getItem(`thunderclap:squallwright:${UNLOCKS_SLOT}`)).toBeNull();
    expect(loadUnlocks(open(storage))).toEqual(emptyUnlocks());
  });
});

describe('nextUnlock (depth24)', () => {
  it('names the cheapest unlock not yet reached, and none once all are', () => {
    const first = [...table.unlocks].sort((a, b) => a.stars - b.stars)[0]!;
    expect(nextUnlock(table, 0)?.stars).toBe(first.stars);
    expect(nextUnlock(table, first.stars)?.stars).toBeGreaterThan(first.stars);
    expect(nextUnlock(table, 999)).toBeNull();
  });
});
