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

/**
 * The in-game choice (settings20, the Settings screen's "Reduce motion"): `auto` follows the OS,
 * `reduce` and `full` override it either way. Module state, set once at boot and on each change
 * by game/settings.ts; every reader below goes through it.
 */
export type MotionChoice = 'auto' | 'reduce' | 'full';
let choice: MotionChoice = 'auto';
const choiceSubs = new Set<() => void>();

/** Set the in-game motion choice and tell every `onReducedMotion` listener whose answer moved. */
export function setMotionChoice(next: MotionChoice): void {
  if (next === choice) return;
  choice = next;
  for (const fn of [...choiceSubs]) fn();
}

/** The in-game motion choice (`auto` until settings load). */
export function motionChoice(): MotionChoice {
  return choice;
}

/** True when the player asked for less motion: the in-game choice, else the OS. */
export function prefersReducedMotion(win: MediaHost | null = host()): boolean {
  if (choice !== 'auto') return choice === 'reduce';
  return query(REDUCE, win);
}

/**
 * Call `fn` whenever the answer of `prefersReducedMotion` changes: the OS setting (while the
 * choice is `auto`) or the in-game choice. Returns the unsubscribe.
 */
export function onReducedMotion(fn: (on: boolean) => void, win = host()): () => void {
  let last = prefersReducedMotion(win);
  const tell = (now: boolean) => {
    if (now === last) return;
    last = now;
    fn(now);
  };
  const check = () => tell(prefersReducedMotion(win));
  const offOs = watch(REDUCE, (osOn) => tell(choice === 'auto' ? osOn : choice === 'reduce'), win);
  choiceSubs.add(check);
  return () => {
    offOs();
    choiceSubs.delete(check);
  };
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
