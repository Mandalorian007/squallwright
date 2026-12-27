import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent, SANDBOX_MAP, setupForMap } from '../content';
import { createRules } from '../rules';
import type { BattleState, GameState, RunState } from '../rules/types';
import { ACHIEVEMENTS, achievementsEarned, hubRewards } from '../stormwatch/rewards';
import { emptyBattles, withWin } from './battles';
import {
  achievementRows,
  battleEnds,
  bestDailyStreak,
  createRecordsSave,
  type EndContext,
  emptyRecords,
  type LifetimeRecord,
  loadRecords,
  MAX_SEEN,
  noteEnd,
  RECORDS_SLOT,
  RECORDS_VERSION,
  readRecords,
  recordsView,
  runStart,
  withEnd,
} from './records';
import { PROGRESS_SLOTS, resetProgress } from './settings';

const content = loadContent();
const rules = createRules(content);
const open = (storage: MemoryStorage) =>
  createRecordsSave({ storage, debounceMs: 0, autoFlush: false });

/** A finished battle on `mapId`: won (or lost) on turn 3 with `kills` felled. */
function ended(mapId: string, won: boolean, kills = 2, houseHit = false): BattleState {
  const b = rules.newBattle(setupForMap(content, mapId, { seed: `rec-${mapId}` }));
  b.phase = won ? 'won' : 'lost';
  b.turn = 3;
  b.stats.kills = kills;
  if (houseHit) {
    const h = b.tiles.find((t) => t.kind === 'house');
    if (h) h.hits = 1;
  }
  return b;
}
const runOf = (over: Partial<RunState> = {}): RunState =>
  ({
    seed: 'run-a',
    stage: 'reward',
    regionsDone: [],
    totals: { battlesWon: 1 },
    glass: 5,
    cores: 0,
    ...over,
  }) as unknown as RunState;
const plain: EndContext = { tutorial: false, daily: null, playSeconds: 60 };

describe('lifetime record (records21)', () => {
  it('counts a run battle once, with the hub’s achievements', () => {
    const s: GameState = { version: 1, run: runOf(), battle: ended('millrace', true, 3) };
    const ends = battleEnds(s, plain, content, SANDBOX_MAP);
    expect(ends).toHaveLength(1);
    let r = emptyRecords();
    for (const e of ends) r = withEnd(r, e);
    expect(r).toMatchObject({
      battlesPlayed: 1,
      battlesWon: 1,
      bossesBeaten: 0,
      drownedBeaten: 3,
      earned: ['first_win'],
    });
    // The same end again (a reload) counts nothing.
    for (const e of battleEnds(s, plain, content, SANDBOX_MAP)) r = withEnd(r, e);
    expect(r.battlesWon).toBe(1);
    expect(r.drownedBeaten).toBe(3);
  });

  it('counts a lost battle’s felled Drowned, and a boss, and a run’s end', () => {
    let r = emptyRecords();
    const lost: GameState = { version: 1, run: runOf(), battle: ended('sluice', false, 4) };
    for (const e of battleEnds(lost, plain, content, SANDBOX_MAP)) r = withEnd(r, e);
    expect(r).toMatchObject({ battlesPlayed: 1, battlesWon: 0, drownedBeaten: 4, earned: [] });
    // A clean boss win: the region's achievement, Every Lamp Lit.
    const boss: GameState = {
      version: 1,
      run: runOf({ totals: { battlesWon: 4 } } as Partial<RunState>),
      battle: ended('mill-dam', true, 1),
    };
    for (const e of battleEnds(boss, plain, content, SANDBOX_MAP)) r = withEnd(r, e);
    expect(r.bossesBeaten).toBe(1);
    expect(r.earned).toEqual(expect.arrayContaining(['first_win', 'reedwater', 'every_lamp']));
    // The final won ends the run won: the Engine Broken.
    const final: GameState = {
      version: 1,
      run: runOf({ stage: 'won', regionsDone: ['a', 'b', 'c', 'd'] } as Partial<RunState>),
      battle: ended('the-eye', true, 1, true),
    };
    const ends = battleEnds(final, plain, content, SANDBOX_MAP);
    expect(ends).toHaveLength(2);
    for (const e of ends) r = withEnd(r, e);
    expect(r.runsWon).toBe(1);
    expect(r.bossesBeaten).toBe(2);
    expect(r.earned).toContain('engine');
  });

  it('earns nothing the hub would not hear of (tutorial, replay), but still counts them', () => {
    let r = emptyRecords();
    const tut: GameState = { version: 1, run: runOf(), battle: ended('millrace', true) };
    for (const e of battleEnds(tut, { ...plain, tutorial: true }, content, SANDBOX_MAP))
      r = withEnd(r, e);
    const replay: GameState = { version: 1, run: null, battle: ended('mill-dam', true) };
    for (const e of battleEnds(replay, plain, content, SANDBOX_MAP)) r = withEnd(r, e);
    expect(r).toMatchObject({ battlesWon: 2, bossesBeaten: 1, earned: [] });
    // The daily is heard of: Weathered the Squall.
    const daily: GameState = { version: 1, run: null, battle: ended('weir', true) };
    const info = { ...plain, daily: { date: '2026-12-26', attempt: 1 } };
    for (const e of battleEnds(daily, info, content, SANDBOX_MAP)) r = withEnd(r, e);
    expect(r.earned).toEqual(['first_win', 'daily']);
    // The sandbox never counts.
    const sand: GameState = { version: 1, run: null, battle: ended('weir', true) };
    (sand.battle as BattleState).mapId = SANDBOX_MAP;
    expect(battleEnds(sand, plain, content, SANDBOX_MAP)).toEqual([]);
  });

  it('counts each run started once', () => {
    let r = withEnd(emptyRecords(), runStart({ seed: 'a' }));
    r = withEnd(r, runStart({ seed: 'a' }));
    r = withEnd(r, runStart({ seed: 'b' }));
    expect(r.runsStarted).toBe(2);
  });

  it('keeps only the last keys', () => {
    let r = emptyRecords();
    for (let i = 0; i < MAX_SEEN + 10; i++) r = withEnd(r, runStart({ seed: `s${i}` }));
    expect(r.seen).toHaveLength(MAX_SEEN);
    expect(r.runsStarted).toBe(MAX_SEEN + 10);
  });

  it('stores ends in its own slot, read back by a fresh store', () => {
    const storage = new MemoryStorage();
    noteEnd(open(storage), runStart({ seed: 'x' }));
    expect(loadRecords(open(storage)).runsStarted).toBe(1);
    expect(storage.getItem(`thunderclap:squallwright:${RECORDS_SLOT}`)).toContain('runsStarted');
    // No storage: nothing throws.
    expect(noteEnd(null, runStart({ seed: 'y' })).runsStarted).toBe(1);
  });

  it('reads old, odd and future payloads safely (the migration path)', () => {
    expect(readRecords(null)).toEqual(emptyRecords());
    const odd = readRecords({ version: 1, runsWon: -3, battlesWon: 2.7, earned: ['a', 1, 'a'] });
    expect(odd).toMatchObject({ runsWon: 0, battlesWon: 2, earned: ['a'], seen: [] });
    expect(readRecords({ version: RECORDS_VERSION + 1, runsWon: 9 }).runsWon).toBe(0);
    const steps = {
      1: (d: LifetimeRecord) => ({ ...d, version: 2, runsWon: d.runsWon + 1 }),
    };
    expect(readRecords({ version: 1, runsWon: 2 }, steps, 2)).toMatchObject({
      version: 2,
      runsWon: 3,
    });
    expect(readRecords({ version: 1, runsWon: 2 }, {}, 2).runsWon).toBe(0);
    const broken = {
      1: () => {
        throw new Error('bad');
      },
    };
    expect(readRecords({ version: 1, runsWon: 2 }, broken, 2).runsWon).toBe(0);
  });

  it('is emptied by Reset progress', () => {
    expect(PROGRESS_SLOTS).toContain(RECORDS_SLOT);
    const storage = new MemoryStorage();
    noteEnd(open(storage), runStart({ seed: 'x' }));
    resetProgress(storage);
    expect(loadRecords(open(storage))).toEqual(emptyRecords());
  });
});

describe('Records page data (records21)', () => {
  it('lists every hub achievement, with a how-to line in text.json', () => {
    const how = content.text.lifetime?.achievements ?? {};
    expect(ACHIEVEMENTS.map((a) => a.id).sort()).toEqual(Object.keys(how).sort());
    // Every achievement the hub rules can grant is in the list.
    const granted = new Set([
      ...achievementsEarned('squallwright.battle_ended', {
        won: true,
        boss: 'dredger',
        region: 'reedwater',
        houses_lost: 0,
        daily: true,
      }),
      ...achievementsEarned('squallwright.run_ended', { won: true }),
    ]);
    for (const id of granted) expect(ACHIEVEMENTS.some((a) => a.id === id)).toBe(true);
    expect(hubRewards('squallwright.run_ended', { won: true }).some((g) => g.kind === 'item')).toBe(
      true,
    );
  });

  it('shows the counts, stars and streak; a boss already won earns its achievement', () => {
    let rec = withEnd(emptyRecords(), runStart({ seed: 'a' }));
    const battles = withWin(withWin(emptyBattles(), 'millrace', 2), 'mill-dam', 3);
    const v = recordsView(rec, battles, 4, content.regions);
    expect(v.stats).toEqual({
      runsStarted: 1,
      runsWon: 0,
      battlesWon: 0,
      bossesBeaten: 0,
      drownedBeaten: 0,
      bestStreak: 4,
      stars: 5,
    });
    expect(v.due).toBe(true);
    const got = v.achievements.filter((a) => a.earned).map((a) => a.id);
    expect(got).toEqual(['first_win', 'reedwater']);
    // A brand-new player: nothing due, nothing earned.
    rec = emptyRecords();
    const none = recordsView(rec, emptyBattles(), 0, content.regions);
    expect(none.due).toBe(false);
    expect(none.achievements.every((a) => !a.earned)).toBe(true);
    expect(achievementRows(rec)).toHaveLength(ACHIEVEMENTS.length);
  });

  it('reads the best daily streak from the daily slot', () => {
    const storage = new MemoryStorage();
    expect(bestDailyStreak(storage)).toBe(0);
    const day = (date: string) => ({ best: { date, won: true }, attempts: 1 });
    storage.setItem(
      'thunderclap:squallwright:daily',
      JSON.stringify({
        v: 1,
        t: 0,
        d: {
          version: 1,
          days: {
            '2026-12-01': day('2026-12-01'),
            '2026-12-02': day('2026-12-02'),
            '2026-12-03': day('2026-12-03'),
            '2026-12-10': day('2026-12-10'),
          },
        },
      }),
    );
    expect(bestDailyStreak(storage)).toBe(3);
  });
});

describe('achievement names in the copy table (i18n2)', () => {
  it('every hub achievement has words.ach.<id>, the hub name itself in English', async () => {
    const { tx, hasCopy } = await import('../content/copy');
    for (const a of ACHIEVEMENTS) {
      expect(hasCopy(`words.ach.${a.id}`), a.id).toBe(true);
      expect(tx(`words.ach.${a.id}`)).toBe(a.title);
    }
  });
});
