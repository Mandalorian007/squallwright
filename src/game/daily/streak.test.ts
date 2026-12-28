import { afterEach, describe, expect, it } from 'vitest';
import { now, setClock } from '../clock';
import { addDays, msUntilNextSquall, utcDateKey } from './date';
import { addResult, type DailyRecord, type DailyResult, emptyRecord } from './record';
import { streakView, waitParts } from './streak';

const result = (date: string, won = true): DailyResult => ({
  date,
  mapId: 'm',
  won,
  reason: won ? 'survived' : 'glassEmpty',
  turns: 4,
  turnLimit: 4,
  glass: won ? 3 : 0,
  glassMax: 3,
  houses: 3,
  housesSaved: won ? 3 : 0,
  kills: 5,
  wrightsDown: 0,
  turnLoss: [0, 0, 0, 0],
});

const played = (...dates: string[]): DailyRecord =>
  dates.reduce((r, d) => addResult(r, result(d)), emptyRecord());

afterEach(() => setClock(null));

describe('streakView (hook28)', () => {
  const today = '2026-12-20';

  it('no record, or an empty one, is no streak', () => {
    expect(streakView(null, today)).toEqual({ days: 0, state: 'none', next: 1, best: 0, ended: 0 });
    expect(streakView(emptyRecord(), today).state).toBe('none');
  });

  it('played today: safe, and tomorrow makes it one more', () => {
    const v = streakView(played(addDays(today, -2), addDays(today, -1), today), today);
    expect(v).toEqual({ days: 3, state: 'safe', next: 4, best: 3, ended: 0 });
  });

  it('played up to yesterday: at risk until today is played', () => {
    const rec = played(addDays(today, -2), addDays(today, -1));
    expect(streakView(rec, today)).toEqual({ days: 2, state: 'risk', next: 3, best: 2, ended: 0 });
    expect(streakView(addResult(rec, result(today)), today).state).toBe('safe');
  });

  it('a missed day resets the streak; the best is kept', () => {
    const rec = played(addDays(today, -4), addDays(today, -3), addDays(today, -2));
    expect(streakView(rec, today)).toEqual({ days: 0, state: 'none', next: 1, best: 3, ended: 3 });
    // Playing after the gap starts again at 1.
    expect(streakView(addResult(rec, result(today)), today)).toEqual({
      days: 1,
      state: 'safe',
      next: 2,
      best: 3,
      ended: 0,
    });
  });

  it('fix29a: an ended streak is told until a new one starts (fix30a: a single day too)', () => {
    // Played 3 days, missed, then an older 5-day run: the latest run is the one told.
    const old = [-12, -11, -10, -9, -8].map((n) => addDays(today, n));
    const rec = played(...old, addDays(today, -5), addDays(today, -4), addDays(today, -3));
    expect(streakView(rec, today)).toMatchObject({ days: 0, ended: 3, best: 5 });
    expect(streakView(played(addDays(today, -3)), today).ended).toBe(1);
    // Still in time (played yesterday): nothing has ended.
    expect(streakView(played(addDays(today, -2), addDays(today, -1)), today).ended).toBe(0);
  });

  it('a lost day still counts as played', () => {
    const rec = addResult(played(addDays(today, -1)), result(today, false));
    expect(streakView(rec, today).days).toBe(2);
  });

  it('follows a fake clock across midnight UTC and across a missed day', () => {
    let t = Date.UTC(2026, 11, 20, 23, 30);
    setClock(() => t);
    const rec = played('2026-12-19', '2026-12-20');
    expect(streakView(rec, utcDateKey(now()))).toMatchObject({ days: 2, state: 'safe' });
    t += 31 * 60 * 1000; // 00:01 on the 21st
    expect(streakView(rec, utcDateKey(now()))).toMatchObject({ days: 2, state: 'risk', next: 3 });
    t += 24 * 3600 * 1000; // the 22nd: the 21st was missed
    expect(streakView(rec, utcDateKey(now()))).toMatchObject({ days: 0, state: 'none', best: 2 });
  });
});

describe('waitParts (hook28)', () => {
  it('rounds up to the minute and never reads zero', () => {
    expect(waitParts(0)).toEqual({ h: 0, m: 1 });
    expect(waitParts(59_000)).toEqual({ h: 0, m: 1 });
    expect(waitParts(61_000)).toEqual({ h: 0, m: 2 });
    expect(waitParts(5 * 3600_000 + 12 * 60_000)).toEqual({ h: 5, m: 12 });
    expect(waitParts(24 * 3600_000)).toEqual({ h: 24, m: 0 });
  });

  it('reads the time to the next squall from the clock', () => {
    setClock(Date.UTC(2026, 11, 20, 18, 48));
    expect(waitParts(msUntilNextSquall(now()))).toEqual({ h: 5, m: 12 });
  });
});
