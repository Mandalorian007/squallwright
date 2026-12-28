import { afterEach, describe, expect, it } from 'vitest';
import { now, nowMs, setClock } from './clock';
import { utcDateKey } from './daily/date';

afterEach(() => setClock(null));

describe('clock (hook28)', () => {
  it('reads the real clock by default', () => {
    const a = Date.now();
    const t = nowMs();
    expect(t).toBeGreaterThanOrEqual(a);
    expect(t).toBeLessThanOrEqual(Date.now());
  });

  it('a fixed fake time is what now() says', () => {
    setClock(Date.UTC(2026, 11, 20, 23, 59, 59));
    expect(utcDateKey(now())).toBe('2026-12-20');
    expect(now().toISOString()).toBe('2026-12-20T23:59:59.000Z');
  });

  it('a fake clock can move: one second later it is the next UTC day', () => {
    let t = Date.UTC(2026, 11, 20, 23, 59, 59);
    setClock(() => t);
    expect(utcDateKey(now())).toBe('2026-12-20');
    t += 1000;
    expect(utcDateKey(now())).toBe('2026-12-21');
  });

  it('null puts the real clock back', () => {
    setClock(0);
    expect(nowMs()).toBe(0);
    setClock(null);
    expect(nowMs()).toBeGreaterThan(1e12);
  });
});
