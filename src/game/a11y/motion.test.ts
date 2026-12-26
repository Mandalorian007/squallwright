import { describe, expect, it } from 'vitest';
import { motionScale, onReducedMotion, prefersMoreContrast, prefersReducedMotion } from './motion';

function fakeWin(matches: Record<string, boolean>) {
  const subs: ((e: { matches: boolean }) => void)[] = [];
  return {
    subs,
    matchMedia: (q: string) =>
      ({
        matches: !!matches[q],
        addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => subs.push(fn),
        removeEventListener: (_: string, fn: (e: { matches: boolean }) => void) =>
          subs.splice(subs.indexOf(fn), 1),
      }) as unknown as MediaQueryList,
  };
}

describe('motion and contrast preferences', () => {
  it('reads the media queries', () => {
    const w = fakeWin({ '(prefers-reduced-motion: reduce)': true });
    expect(prefersReducedMotion(w)).toBe(true);
    expect(prefersMoreContrast(w)).toBe(false);
    expect(motionScale(0.25, w)).toBe(0.25);
    expect(motionScale(0, fakeWin({}))).toBe(1);
  });

  it('answers false with no window', () => {
    expect(prefersReducedMotion(null)).toBe(false);
    expect(motionScale(0, null)).toBe(1);
  });

  it('subscribes and unsubscribes', () => {
    const w = fakeWin({});
    const seen: boolean[] = [];
    const off = onReducedMotion((on) => seen.push(on), w);
    for (const fn of w.subs) fn({ matches: true });
    off();
    expect(seen).toEqual([true]);
    expect(w.subs).toHaveLength(0);
  });
});

describe('the in-game motion choice (settings20)', () => {
  it('overrides the OS either way and tells listeners only when the answer moves', async () => {
    const { setMotionChoice } = await import('./motion');
    const osOn = fakeWin({ '(prefers-reduced-motion: reduce)': true });
    const seen: boolean[] = [];
    const off = onReducedMotion((on) => seen.push(on), osOn);
    setMotionChoice('full');
    expect(prefersReducedMotion(osOn)).toBe(false);
    setMotionChoice('reduce');
    expect(prefersReducedMotion(osOn)).toBe(true);
    setMotionChoice('auto');
    expect(prefersReducedMotion(osOn)).toBe(true);
    // An OS change while overridden is not news.
    setMotionChoice('full');
    for (const fn of osOn.subs) fn({ matches: true });
    off();
    setMotionChoice('auto');
    expect(seen).toEqual([false, true, false]);
  });
});
