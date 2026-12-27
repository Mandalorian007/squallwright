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
  unlockRows,
  unseenUnlocks,
} from './unlocks';

const table = unlockTable(loadContent().upgrades);
const first = table.unlocks[0]!;
const dusk = table.unlocks.find((u) => u.scheme === 'dusk')!;
const open = (storage: MemoryStorage) =>
  createUnlocksSave({ storage, debounceMs: 0, autoFlush: false });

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
