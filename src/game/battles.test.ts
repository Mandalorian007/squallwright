import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import type { RunState } from '../rules/types';
import {
  BATTLES_SLOT,
  BATTLES_VERSION,
  type BattleRecord,
  battleList,
  bestOf,
  canReplay,
  createBattlesSave,
  emptyBattles,
  listTotal,
  loadBattles,
  noteWin,
  readBattles,
  starSum,
  withRunStars,
  withWin,
} from './battles';
import { PROGRESS_SLOTS, resetProgress } from './settings';

const open = (storage: MemoryStorage) =>
  createBattlesSave({ storage, debounceMs: 0, autoFlush: false });

describe('best-stars record (levels21)', () => {
  it('keeps the best stars per map, never lowering them', () => {
    let r = emptyBattles();
    expect(bestOf(r, 'weir')).toBe(0);
    r = withWin(r, 'weir', 2);
    expect(bestOf(r, 'weir')).toBe(2);
    r = withWin(r, 'weir', 1);
    expect(bestOf(r, 'weir')).toBe(2);
    r = withWin(r, 'weir', 3);
    expect(bestOf(r, 'weir')).toBe(3);
    // A win is always worth at least one star; more than three is three.
    expect(bestOf(withWin(r, 'sluice', 0), 'sluice')).toBe(1);
    expect(bestOf(withWin(r, 'sluice', 9), 'sluice')).toBe(3);
    expect(starSum(withWin(r, 'sluice', 2))).toBe(5);
  });

  it('stores wins in its own slot and says when a win beats the record', () => {
    const storage = new MemoryStorage();
    const save = open(storage);
    expect(noteWin(save, 'millrace', 2)).toEqual({ before: 0, best: 2, improved: true });
    expect(noteWin(save, 'millrace', 1)).toEqual({ before: 2, best: 2, improved: false });
    expect(noteWin(save, 'millrace', 3)).toEqual({ before: 2, best: 3, improved: true });
    // A fresh store over the same storage reads it back.
    expect(loadBattles(open(storage)).best).toEqual({ millrace: 3 });
    expect(storage.getItem(`thunderclap:squallwright:${BATTLES_SLOT}`)).toContain('millrace');
    // No storage: the win still reports, nothing throws.
    expect(noteWin(null, 'weir', 2).improved).toBe(true);
  });

  it('reads old, odd and future payloads safely (the migration path)', () => {
    expect(readBattles(null)).toEqual(emptyBattles());
    expect(readBattles({ version: 1, best: { a: 2, b: 7, c: 'x', d: 0 } }).best).toEqual({ a: 2 });
    // A payload from a newer build is not read (empty, not a crash).
    expect(readBattles({ version: BATTLES_VERSION + 1, best: { a: 3 } }).best).toEqual({});
    // A v1 payload walks every step up to the target.
    const steps = {
      1: (d: BattleRecord) => ({ version: 2, best: { ...d.best, extra: 1 as const } }),
    };
    expect(readBattles({ version: 1, best: { a: 3 } }, steps, 2)).toEqual({
      version: 2,
      best: { a: 3, extra: 1 },
    });
    // A missing or broken step gives an empty record.
    expect(readBattles({ version: 1, best: { a: 3 } }, {}, 2).best).toEqual({});
    const broken = {
      1: () => {
        throw new Error('bad');
      },
    };
    expect(readBattles({ version: 1, best: { a: 3 } }, broken, 2).best).toEqual({});
  });

  it('folds a saved run’s stars in, the boss by the index past the pool', () => {
    const run = {
      regionMaps: { reedwater: ['millrace', 'sluice', 'reedbeds'] },
      stars: [
        { region: 'reedwater', battle: 0, stars: 3 },
        { region: 'reedwater', battle: 1, stars: 1 },
        { region: 'reedwater', battle: 3, stars: 2 },
      ],
    } as unknown as RunState;
    const r = withRunStars(emptyBattles(), run, (id) => loadContent().regions[id]?.bossMap);
    expect(r.best).toEqual({ millrace: 3, sluice: 1, 'mill-dam': 2 });
    // Never lowers what is already there.
    expect(
      withRunStars(withWin(emptyBattles(), 'sluice', 3), run, () => undefined).best.sluice,
    ).toBe(3);
    expect(withRunStars(emptyBattles(), null, () => undefined)).toEqual(emptyBattles());
  });

  it('is emptied by Reset progress', () => {
    expect(PROGRESS_SLOTS).toContain(BATTLES_SLOT);
    const storage = new MemoryStorage();
    noteWin(open(storage), 'weir', 3);
    resetProgress(storage);
    expect(loadBattles(open(storage)).best).toEqual({});
  });
});

describe('the Battles list (levels21)', () => {
  const content = loadContent();

  it('lists every region in order, pool maps then the boss, no dev maps', () => {
    const list = battleList(content, emptyBattles());
    expect(list.map((r) => r.id)).toEqual(Object.keys(content.regions));
    const reed = list[0]!;
    expect(reed.battles.map((b) => b.id)).toEqual([
      ...content.regions.reedwater!.mapPool,
      content.regions.reedwater!.bossMap,
    ]);
    expect(reed.battles.at(-1)?.boss).toBe(true);
    expect(list.flatMap((r) => r.battles).some((b) => b.id === 'sandbox')).toBe(false);
    // The final is the Bay's boss.
    expect(list.at(-1)?.battles.map((b) => b.id)).toEqual(['the-eye']);
  });

  it('unlocks only won battles, bosses too once beaten', () => {
    expect(
      battleList(content, emptyBattles())
        .flatMap((r) => r.battles)
        .every((b) => !b.unlocked),
    ).toBe(true);
    let rec = withWin(emptyBattles(), 'weir', 2);
    rec = withWin(rec, 'mill-dam', 1);
    const all = battleList(content, rec).flatMap((r) => r.battles);
    expect(all.filter((b) => b.unlocked).map((b) => b.id)).toEqual(['weir', 'mill-dam']);
    expect(all.find((b) => b.id === 'weir')?.best).toBe(2);
    expect(canReplay(content, rec, 'mill-dam')).toBe(true);
    expect(canReplay(content, rec, 'blowhole')).toBe(false);
    // A record naming a map this build has not got is ignored, not listed.
    expect(canReplay(content, withWin(rec, 'gone-map', 3), 'gone-map')).toBe(false);
  });

  it('fix30a: a boss row carries the boss name the caller gives, else the map name', () => {
    const namer = (r: string) => (r === 'reedwater' ? 'The Dredger' : null);
    const named = battleList(content, emptyBattles(), namer).flatMap((r) => r.battles);
    expect(named.find((b) => b.id === 'mill-dam')?.name).toBe('The Dredger');
    // A pool map keeps its own name; a region the namer does not know keeps the map's.
    expect(named.find((b) => b.id === 'weir')?.name).toBe(content.maps.weir!.name);
    expect(named.find((b) => b.id === 'blowhole')?.name).toBe(content.maps.blowhole!.name);
    const plain = battleList(content, emptyBattles()).flatMap((r) => r.battles);
    expect(plain.find((b) => b.id === 'mill-dam')?.name).toBe(content.maps['mill-dam']!.name);
  });

  it('totals the stars against three per battle', () => {
    const rec = withWin(withWin(emptyBattles(), 'weir', 2), 'blowhole', 3);
    const list = battleList(content, rec);
    const n = list.reduce((k, r) => k + r.battles.length, 0);
    expect(listTotal(list)).toEqual({ got: 5, of: n * 3 });
  });
});

describe('fix26b: the record keeps which goals a win met', () => {
  it('readBattles keeps well-formed goal lists and drops junk', () => {
    const r = readBattles({ version: 1, best: { weir: 2 }, met: { weir: ['houses', 7], x: 'no' } });
    expect(r.met).toEqual({ weir: ['houses'] });
  });
  it('noteWin stores the goals met', () => {
    const save = createBattlesSave({
      storage: new MemoryStorage(),
      debounceMs: 0,
      autoFlush: false,
    });
    noteWin(save, 'weir', 2, ['bonus']);
    expect(loadBattles(save).met?.weir).toEqual(['bonus']);
  });
  it('the Battles list runs in content order, not run order (documented in battleList)', () => {
    const list = battleList(loadContent(), withWin(emptyBattles(), 'weir', 1));
    const reed = list.find((r) => r.id === 'reedwater')!;
    const pool = loadContent().regions.reedwater!.mapPool;
    expect(reed.battles.map((b) => b.id).slice(0, pool.length)).toEqual(pool);
  });
});
