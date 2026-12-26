/**
 * The player's motion and contrast preferences, from the OS through CSS media queries. Read
 * them where motion is made: camera eases, screen shake, sky flashes and HUD animations
 * (docs/archive/workstreams/a11y.md, Requests). Safe to call outside a browser (answers false).
 */

type MediaHost = { matchMedia?: (q: string) => MediaQueryList };

const REDUCE = '(prefers-reduced-motion: reduce)';
const MORE = '(prefers-contrast: more)';

const host = (): MediaHost | null =>
  typeof window === 'undefined' ? null : (window as unknown as MediaHost);

function query(q: string, win: MediaHost | null): boolean {
  return !!win?.matchMedia && win.matchMedia(q).matches;
}

function watch(q: string, fn: (on: boolean) => void, win: MediaHost | null): () => void {
  const mq = win?.matchMedia ? win.matchMedia(q) : null;
  if (!mq) return () => {};
  const on = (e: MediaQueryListEvent) => fn(e.matches);
  mq.addEventListener('change', on);
  return () => mq.removeEventListener('change', on);
}

/** True when the player asked the OS for less motion. */
export function prefersReducedMotion(win: MediaHost | null = host()): boolean {
  return query(REDUCE, win);
}

/** Call `fn` whenever the reduced-motion setting changes. Returns the unsubscribe. */
export function onReducedMotion(fn: (on: boolean) => void, win = host()): () => void {
  return watch(REDUCE, fn, win);
}

/** True when the player asked the OS for more contrast. */
export function prefersMoreContrast(win: MediaHost | null = host()): boolean {
  return query(MORE, win);
}

/** Call `fn` whenever the contrast setting changes. Returns the unsubscribe. */
export function onMoreContrast(fn: (on: boolean) => void, win = host()): () => void {
  return watch(MORE, fn, win);
}

/**
 * How much motion to make: 1 normally, `reduced` (default 0) under reduced motion. Multiply
 * camera ease distance, shake amplitude and flash strength by it. Read once per scene enter (or
 * on `onReducedMotion`), never per frame.
 */
export function motionScale(reduced = 0, win: MediaHost | null = host()): number {
  return prefersReducedMotion(win) ? reduced : 1;
}
