import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { createRules } from '../../rules/index';
import { createRng, dailySeed } from '../../rules/rng';
import type { BattleState } from '../../rules/types';
import { chooseBotAction, createController } from '../controller';
import { battleState } from '../controller/replay';
import {
  addDays,
  addResult,
  copyText,
  createDailySave,
  createGlassTrack,
  DAILY_SKIPS_REGION,
  type DailyResult,
  dailyMapId,
  dailyMapPool,
  dailyPayload,
  dailyResult,
  dailySetup,
  dayIndex,
  emptyRecord,
  isBetter,
  isDateKey,
  msUntilNextSquall,
  readRecord,
  recordResult,
  reportDaily,
  SHARE_MAX,
  shareLegend,
  shareText,
  squallNumber,
  streaks,
  utcDateKey,
} from './index';
import { starsOfResult } from './record';

const content = loadContent();
const rules = createRules(content);

const result = (over: Partial<DailyResult> = {}): DailyResult => ({
  date: '2026-12-15',
  mapId: 'millrace',
  won: true,
  reason: 'survived',
  turns: 5,
  turnLimit: 5,
  glass: 5,
  glassMax: 7,
  houses: 11,
  housesSaved: 9,
  kills: 6,
  wrightsDown: 0,
  turnLoss: [0, 0, 1, 0, 1],
  ...over,
});

describe('dates', () => {
  it('reads UTC, not local time', () => {
    expect(utcDateKey(new Date('2026-12-15T23:59:59.999Z'))).toBe('2026-12-15');
    expect(utcDateKey(new Date('2026-12-16T00:00:00Z'))).toBe('2026-12-16');
    expect(utcDateKey(new Date('2026-12-15T20:00:00-05:00'))).toBe('2026-12-16');
  });
  it('validates and steps days', () => {
    expect(isDateKey('2026-12-15')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-1-5')).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(dayIndex('1970-01-02')).toBe(1);
    expect(squallNumber('2026-12-15')).toBe(1);
    expect(squallNumber('2027-01-01')).toBe(18);
    expect(msUntilNextSquall(new Date('2026-12-15T18:00:00Z'))).toBe(6 * 3600_000);
  });
});

describe('dailySetup', () => {
  it('gives the same squall for the same date', () => {
    const a = dailySetup(content, '2026-12-15');
    const b = dailySetup(loadContent(), '2026-12-15');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.seed).toBe(dailySeed('2026-12-15'));
    expect(a.battle.seed).toBe(`${a.seed}/battle`);
    // The battle it makes is the same too.
    expect(JSON.stringify(rules.newBattle(a.battle))).toBe(
      JSON.stringify(rules.newBattle(b.battle)),
    );
  });

  it('differs from day to day', () => {
    const days = Array.from({ length: 30 }, (_, i) => addDays('2026-12-15', i));
    const setups = days.map((d) => dailySetup(content, d));
    expect(new Set(setups.map((s) => s.seed)).size).toBe(30);
    const looks = new Set(setups.map((s) => `${s.mapId}|${s.upgrades.join()}|${s.weather}`));
    expect(looks.size).toBeGreaterThan(20);
    // No map two days running, cycle seams included.
    for (let i = 1; i < setups.length; i++) {
      expect(setups[i]?.mapId).not.toBe(setups[i - 1]?.mapId);
    }
  });

  it("never falls on the first region's maps (a run's battle 1 and the tutorial)", () => {
    const pool = dailyMapPool(content);
    const first = content.regions[DAILY_SKIPS_REGION];
    expect(first?.mapPool.length).toBeGreaterThan(0);
    for (const id of first?.mapPool ?? []) expect(pool).not.toContain(id);
    for (let i = 0; i < 60; i++) {
      const s = dailySetup(content, addDays('2026-12-15', i));
      expect(s.regionId).not.toBe(DAILY_SKIPS_REGION);
    }
  });

  it('deals every map of the pool once per cycle', () => {
    const pool = dailyMapPool(content);
    expect(pool.length).toBeGreaterThan(1);
    const n = pool.length;
    const start = Math.ceil(dayIndex('2026-12-15') / n) * n;
    const first = addDays('1970-01-01', start);
    const cycle = Array.from({ length: n }, (_, i) => dailyMapId(content, addDays(first, i)));
    expect([...cycle].sort()).toEqual(pool);
  });

  it('always picks a valid map, loadout and deck (two years of days)', () => {
    const pool = new Set(dailyMapPool(content));
    for (let i = 0; i < 730; i++) {
      const s = dailySetup(content, addDays('2026-12-15', i));
      const map = content.maps[s.mapId];
      expect(map, s.mapId).toBeDefined();
      expect(pool.has(s.mapId)).toBe(true);
      expect(map?.kind).toBe('battle');
      expect(map?.turnLimit).toBeGreaterThan(0);
      expect(s.battle.map).toBe(map);
      expect(s.upgrades.length).toBe(2);
      const wrights = s.upgrades.map((u) => content.upgrades[u]?.wright);
      expect(new Set(wrights).size).toBe(2);
      expect(s.weather).not.toBe('calm');
      expect(s.battle.deck?.some((e) => e.kind === s.weather)).toBe(true);
      expect(s.battle.glass).toBe(s.battle.glassMax);
    }
  });

  it('rejects a bad date', () => {
    expect(() => dailySetup(content, '2026-13-01')).toThrow(RangeError);
  });
});

/** Play a squall to its end with the bot, through the controller, tracking the glass. */
function playDaily(date: string): { battle: BattleState; result: DailyResult } {
  const daily = dailySetup(content, date);
  const ctl = createController(rules, { initial: battleState(rules, daily.battle) });
  const track = createGlassTrack(daily.battle.glassMax);
  ctl.subscribe((_e, s) => s.battle && track.note(s.battle));
  const rng = createRng(`bot/${date}`);
  for (let i = 0; i < 3000; i++) {
    const b = ctl.state.battle;
    if (!b || b.phase === 'won' || b.phase === 'lost') break;
    const a = chooseBotAction(rules, ctl.state, rng);
    if (!a) break;
    ctl.dispatch(a);
  }
  const battle = ctl.state.battle as BattleState;
  return { battle, result: dailyResult(daily, battle, track.losses()) };
}

describe('a played squall', () => {
  it('plays to an end and gives a consistent result', () => {
    for (const date of ['2026-12-15', '2026-12-16', '2026-12-17']) {
      const { battle, result: r } = playDaily(date);
      expect(battle.result).not.toBeNull();
      expect(r.won).toBe(battle.result?.outcome === 'won');
      expect(r.turnLoss.length).toBe(r.turns);
      expect(r.turnLoss.reduce((a, b) => a + b, 0)).toBe(r.glassMax - r.glass);
      expect(r.housesSaved).toBeLessThanOrEqual(r.houses);
      const text = shareText(r, squallNumber(date));
      expect(text.length).toBeLessThan(SHARE_MAX);
      expect(text).not.toContain(r.mapId);
    }
  });

  it('refuses a battle that is not over', () => {
    const daily = dailySetup(content, '2026-12-15');
    expect(() => dailyResult(daily, rules.newBattle(daily.battle))).toThrow(RangeError);
  });
});

describe('the glass track', () => {
  it('counts the glass lost per turn and follows a rewind', () => {
    const t = createGlassTrack(7);
    const b = (turn: number, glass: number) => ({ turn, glass }) as BattleState;
    t.note(b(1, 7));
    t.note(b(1, 6));
    t.note(b(2, 6));
    t.note(b(2, 4));
    t.note(b(2, 6)); // a rewind takes it back
    t.note(b(3, 5));
    expect(t.losses()).toEqual([1, 0, 1]);
  });
});

describe('record and streaks', () => {
  it('keeps the best result per date and counts attempts', () => {
    let rec = addResult(emptyRecord(), result({ won: false, reason: 'glassEmpty', glass: 0 }));
    rec = addResult(rec, result({ glass: 3 }));
    rec = addResult(rec, result({ glass: 2 }));
    const day = rec.days['2026-12-15'];
    expect(day?.attempts).toBe(3);
    expect(day?.firstWon).toBe(false);
    expect(day?.best.glass).toBe(3);
    expect(day?.best.won).toBe(true);
  });

  it('orders results: a win, then glass, then houses', () => {
    expect(isBetter(result(), result({ won: false, reason: 'glassEmpty', glass: 7 }))).toBe(true);
    expect(isBetter(result({ glass: 6 }), result())).toBe(true);
    expect(isBetter(result({ housesSaved: 10 }), result())).toBe(true);
    expect(isBetter(result(), result())).toBe(false);
  });

  it('counts played and won streaks back from today or yesterday', () => {
    let rec = emptyRecord();
    const add = (date: string, won: boolean) => {
      rec = addResult(rec, result({ date, won, reason: won ? 'survived' : 'glassEmpty' }));
    };
    add('2026-12-10', true);
    add('2026-12-12', true);
    add('2026-12-13', false);
    add('2026-12-14', true);
    // Today not played yet: the streaks still count up to yesterday.
    expect(streaks(rec, '2026-12-15')).toEqual({
      played: 3,
      won: 1,
      longestPlayed: 3,
      longestWon: 1,
    });
    add('2026-12-15', true);
    expect(streaks(rec, '2026-12-15')).toMatchObject({ played: 4, won: 2, longestWon: 2 });
    // A whole day missed breaks both.
    expect(streaks(rec, '2026-12-17')).toMatchObject({ played: 0, won: 0, longestPlayed: 4 });
  });

  it('saves the record in its own slot and reads it back', () => {
    const storage = new MemoryStorage();
    const save = createDailySave({ storage, debounceMs: 0, autoFlush: false });
    expect(save.key).toBe('thunderclap:squallwright:daily');
    recordResult(save, result());
    const again = createDailySave({ storage, debounceMs: 0, autoFlush: false });
    expect(readRecord(again).days['2026-12-15']?.best.glass).toBe(5);
  });

  it('recovers from garbage in the slot', () => {
    const storage = new MemoryStorage();
    storage.setItem('thunderclap:squallwright:daily', '{not json');
    const save = createDailySave({ storage, debounceMs: 0, autoFlush: false });
    expect(readRecord(save)).toEqual(emptyRecord());
  });
});

describe('share text', () => {
  it('is short, spoiler-free and names the day', () => {
    const text = shareText(result(), 1);
    expect(text).toBe(
      [
        t('share.title', { n: 1 }),
        `2026-12-15 · ${t('share.outcome.survived')} ★☆☆`,
        t('share.stats', { turns: '5/5', glass: 5, glassMax: 7, saved: 9, houses: 11 }),
        '🟩🟩🟧🟩🟧',
      ].join('\n'),
    );
    expect(text.length).toBeLessThan(SHARE_MAX);
  });

  it('marks turns never reached and a lost squall', () => {
    const text = shareText(
      result({ won: false, reason: 'glassEmpty', turns: 3, glass: 0, turnLoss: [2, 3, 2] }),
      4,
    );
    expect(text).toContain(t('share.outcome.glassEmpty'));
    expect(text).not.toContain('★');
    expect(text).toContain('🟥🟥🟥⬛⬛');
    // One row of squares only: the glass left is the number on the line above (launch1).
    expect(text).toMatch(/ 0\/7 /);
    expect(text).not.toContain('⬛⬛⬛⬛⬛⬛⬛');
    expect(text.split('\n')).toHaveLength(4);
  });

  it('focus35: colour-blind mode shares squares that differ by more than red and green', () => {
    const r = result({ turns: 4, turnLoss: [0, 1, 2, 0] });
    expect(shareText(r, 1, true).split('\n').at(-1)).toBe('🟦🟨🟥🟦⬛');
    expect(shareText(r, 1).split('\n').at(-1)).toBe('🟩🟧🟥🟩⬛');
    // The legend under the card names the same squares, and stays plain text.
    for (const q of ['🟦', '🟨', '🟥', '⬛']) expect(shareLegend(true)).toContain(q);
    expect(shareLegend(true)).not.toMatch(/🟩|🟧/);
    expect(shareLegend(false)).toBe(t('share.legend'));
  });

  it('copies with the clipboard, then the fallback, then asks for a manual copy', async () => {
    const writeText = vi.fn(async () => {});
    expect(await copyText('hi', { clipboard: { writeText }, document: null })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('hi');
    const denied = { writeText: vi.fn(async () => Promise.reject(new Error('no'))) };
    expect(await copyText('hi', { clipboard: denied, document: null })).toBe('manual');
  });
});

describe('stormwatch hook', () => {
  it('is inert while the hub URL is null, or without an emitter', () => {
    const emit = vi.fn();
    expect(reportDaily(result(), emit, null)).toBe(false);
    expect(reportDaily(result(), null)).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it('reports by default now the committed hub URL is set (D-029)', () => {
    const emit = vi.fn();
    expect(reportDaily(result(), emit)).toBe(true);
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('emits a strict daily payload when the hub is on', () => {
    const emit = vi.fn();
    expect(reportDaily(result(), emit, 'https://hub.example')).toBe(true);
    expect(emit).toHaveBeenCalledWith('squallwright.battle_ended', dailyPayload(result()));
    expect(dailyPayload(result())).toEqual({
      won: true,
      turns: 5,
      houses_lost: 2,
      glass_left: 5,
      kills: 6,
      wrights_down: 0,
      play_seconds: 0,
      daily: true,
      daily_date: '2026-12-15',
    });
  });
});

describe('daily stars from a record saved before stars (D-032)', () => {
  // A fresh result counts house HITS; an old record has no hit count. The squall starts with a
  // full glass and only a house hit takes glass, so the glass lost gives the same count.
  it('a record without `stars` reads the same stars it would have been given', () => {
    let g = rules.newRun({ seed: 'daily-stars', mode: 'standard', date: null });
    g = rules.applyAction(g, { type: 'chooseRegion', region: 'reedwater' }).state;
    const b = structuredClone(g.battle!);
    b.glass = b.glassMax;
    const house = b.tiles.find((t) => t.kind === 'house')!;
    house.hits = 2; // the same house, hit twice: two hits, two hearts
    b.stats.housesHit = 2;
    b.glass -= 2;
    b.result = { outcome: 'won', reason: 'shoreCleared' } as never;
    const r = dailyResult({ date: '2026-12-18', mapId: b.mapId }, b);
    const { stars: _drop, ...legacy } = r;
    expect(r.stars).toBe(1);
    expect(starsOfResult(legacy)).toBe(starsOfResult(r));
  });

  it('an old clean win still reads three stars, and a loss none', () => {
    const base = { houses: 4, housesSaved: 4, glass: 10, glassMax: 10 };
    expect(starsOfResult({ ...base, won: true })).toBe(3);
    expect(starsOfResult({ ...base, won: false })).toBe(0);
    // Damaged houses stay a floor if the glass numbers say less.
    expect(starsOfResult({ ...base, housesSaved: 2, won: true })).toBe(1);
  });
});

describe('fix29a (panel23e #2): daily stars follow D-087, as the battles do', () => {
  // The bonus pill said Missed, yet the result read ★★★: the daily scored by houses alone.
  const won = (over: (b: BattleState) => void): DailyResult => {
    let g = rules.newRun({ seed: 'daily-d087', mode: 'standard', date: null });
    g = rules.applyAction(g, { type: 'chooseRegion', region: 'reedwater' }).state;
    const b = structuredClone(g.battle!);
    b.bonus = { kind: 'bumpKill', n: 1, count: 0 };
    b.stats.housesHit = 0;
    over(b);
    b.phase = 'won';
    b.result = { outcome: 'won', reason: 'shoreCleared' } as never;
    return dailyResult({ date: '2026-12-18', mapId: b.mapId }, b);
  };

  it('a clean win with the bonus missed is two stars, not three', () => {
    const r = won((b) => {
      b.bonus = { ...b.bonus!, failed: true };
    });
    expect(r.stars).toBe(2);
    expect(starsOfResult(r)).toBe(2);
    expect(shareText(r, 14)).toContain('★★☆');
    expect(shareText(r, 14)).not.toContain('★★★');
  });

  it('a clean win with the bonus met is three; a house hit takes one', () => {
    expect(won((b) => (b.bonus = { ...b.bonus!, done: true })).stars).toBe(3);
    const hit = won((b) => {
      b.bonus = { ...b.bonus!, done: true };
      b.stats.housesHit = 1;
    });
    expect(hit.stars).toBe(2);
  });

  it('a win with the bonus missed and a house hit is one star; a loss none', () => {
    expect(
      won((b) => {
        b.stats.housesHit = 2;
      }).stars,
    ).toBe(1);
  });
});
