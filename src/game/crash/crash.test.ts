// @vitest-environment happy-dom
import { installCrashScreen } from '@thunderclap-engine/engine';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t as copy } from '../../content/copy';
import { classify, createCrashGuard, detailOf, isChunkLoadError, LOOP_MS } from '.';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function rootEl(): HTMLElement {
  const root = document.createElement('main');
  root.id = 'app';
  document.body.append(root);
  return root;
}

const RELOAD = copy('crash.reload');
const BACK = copy('crash.backToTitle');

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});
const card = (root: HTMLElement) => root.querySelector<HTMLElement>('.engine-msg');
const buttons = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLButtonElement>('.engine-msg__btn')].map((b) => b.textContent);
const press = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('.engine-msg__btn')]
    .find((b) => b.textContent === label)
    ?.click();

/** An error whose stack starts in the page's own script, as a scene's throw would. */
function ownError(message: string): Error {
  const e = new Error(message);
  e.stack = `Error: ${message}\n    at tick (${location.origin}/assets/index-abc.js:1:2)`;
  return e;
}

describe('isChunkLoadError', () => {
  it('knows each browser’s failed module load, and nothing else', () => {
    for (const m of [
      'Failed to fetch dynamically imported module: https://x/assets/a-1.js',
      'Importing a module script failed.',
      'error loading dynamically imported module: https://x/assets/a-1.js',
      'Unable to preload CSS for /assets/index-1.css',
    ]) {
      expect(isChunkLoadError(new TypeError(m))).toBe(true);
    }
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: '' })).toBe(true);
    expect(isChunkLoadError(new TypeError('Failed to fetch'))).toBe(false);
    expect(isChunkLoadError(new Error('boom'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(42)).toBe(false);
  });
});

describe('classify', () => {
  it('a stale chunk is an update, whatever the engine thought', () => {
    const e = new TypeError('Failed to fetch dynamically imported module: /assets/x.js');
    expect(classify(e, false)).toBe('update');
    expect(classify(e, true)).toBe('update');
  });
  it('Stormwatch never crashes the game', () => {
    expect(classify(new Error('stormwatch: hub down'), true)).toBe('ignore');
    expect(classify({ name: 'StormwatchError', message: 'x' }, true)).toBe('ignore');
  });
  it('otherwise follows the engine’s own-error filter', () => {
    expect(classify(new Error('boom'), true)).toBe('crash');
    expect(classify(new Error('boom'), false)).toBe('ignore');
  });
});

describe('detailOf', () => {
  it('is short and names the error', () => {
    expect(detailOf(new TypeError('x is undefined'))).toBe('TypeError: x is undefined');
    expect(detailOf('plain')).toBe('plain');
    expect(detailOf({})).toBeUndefined();
    expect(detailOf(new Error('y'.repeat(300)))?.length).toBe(118);
  });
});

describe('the crash screen', () => {
  it('flushes the save first, says the run is saved, and offers Reload and Back to title', () => {
    quiet();
    const root = rootEl();
    const order: string[] = [];
    const reload = vi.fn();
    const guard = createCrashGuard({
      root,
      flush: () => {
        order.push('flush');
        return true;
      },
      reload,
    });
    const toTitle = vi.fn(() => order.push('title'));
    guard.setTitle(toTitle);
    guard.report(new Error('scene broke'));
    expect(order).toEqual(['flush']);
    expect(card(root)?.textContent).toContain(copy('crash.heading'));
    expect(card(root)?.textContent).toContain(copy('crash.saved'));
    expect(card(root)?.textContent).toContain(
      copy('crash.details', { detail: 'Error: scene broke' }),
    );
    expect(root.dataset.scene).toBe('crash');
    expect(buttons(root)).toEqual([RELOAD, BACK]);
    press(root, RELOAD);
    expect(reload).toHaveBeenCalledOnce();
    press(root, BACK);
    expect(toTitle).toHaveBeenCalledOnce();
    expect(card(root)).toBeNull();
    expect(guard.showing).toBeNull();
  });

  it('does not claim a save it could not make', () => {
    quiet();
    for (const flush of [
      () => false,
      () => {
        throw new Error('quota');
      },
    ]) {
      const root = rootEl();
      createCrashGuard({ root, flush }).report(new Error('x'));
      expect(card(root)?.textContent).not.toContain(copy('crash.saved'));
      expect(card(root)?.textContent).toContain(copy('crash.unsaved'));
      root.remove();
    }
  });

  it('offers Reload only before the title exists, and after a crash right after Back to title', () => {
    quiet();
    const root = rootEl();
    let t = 0;
    const guard = createCrashGuard({ root, flush: () => true, now: () => t });
    guard.report(new Error('boot-ish'));
    expect(buttons(root)).toEqual([RELOAD]);
    // Reload-only screen stays; a fresh guard with a title:
    root.innerHTML = '';
    const g2 = createCrashGuard({ root, flush: () => true, now: () => t });
    g2.setTitle(() => undefined);
    g2.report(new Error('one'));
    press(root, BACK);
    t += LOOP_MS - 1;
    g2.report(new Error('the title broke too'));
    expect(buttons(root)).toEqual([RELOAD]);
  });

  it('shows one screen at a time, and never over a fallback screen', () => {
    quiet();
    const root = rootEl();
    const flush = vi.fn(() => true);
    const guard = createCrashGuard({ root, flush });
    guard.report(new Error('one'));
    guard.report(new Error('two'));
    expect(root.querySelectorAll('.engine-msg')).toHaveLength(1);
    expect(flush).toHaveBeenCalledOnce();

    const r2 = rootEl();
    const lost = document.createElement('div');
    lost.className = 'engine-msg';
    lost.dataset.fallback = 'lost';
    r2.append(lost);
    const g2 = createCrashGuard({ root: r2, flush });
    g2.report(new Error('x'));
    g2.showUpdate();
    expect(r2.querySelectorAll('.engine-msg')).toHaveLength(1);
  });

  it('Back to title that throws comes back as the crash screen', () => {
    quiet();
    const root = rootEl();
    let t = 0;
    const guard = createCrashGuard({ root, flush: () => true, now: () => (t += LOOP_MS * 2) });
    guard.setTitle(() => {
      throw new Error('title broke');
    });
    guard.report(new Error('one'));
    press(root, BACK);
    expect(card(root)?.textContent).toContain('title broke');
  });
});

describe('the update prompt', () => {
  it('says a new version is available and reloads on a tap', () => {
    quiet();
    const root = rootEl();
    const reload = vi.fn();
    const guard = createCrashGuard({ root, flush: () => true, reload });
    guard.showUpdate();
    guard.showUpdate();
    expect(root.querySelectorAll('.engine-msg')).toHaveLength(1);
    expect(card(root)?.textContent).toContain(copy('crash.update.heading'));
    expect(root.dataset.scene).toBe('update');
    press(root, copy('crash.tapToReload'));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('answers Vite’s preload error and cancels it', () => {
    quiet();
    const root = rootEl();
    const guard = createCrashGuard({ root, flush: () => true });
    const off = guard.watchChunks(window);
    const ev = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(guard.showing).toBe('update');
    off();
  });
});

describe('behind the engine’s window guard', () => {
  /** The engine guard, as createGame installs it, with this guard deciding. */
  function setup() {
    quiet();
    const root = rootEl();
    const guard = createCrashGuard({ root, flush: () => true });
    guard.setTitle(() => undefined);
    const engine = installCrashScreen({ root, win: window, isFatal: guard.isFatal });
    return { root, guard, engine };
  }
  const errorEvent = (init: ErrorEventInit) => window.dispatchEvent(new ErrorEvent('error', init));
  const rejection = (reason: unknown) => {
    const ev = new Event('unhandledrejection') as Event & { reason: unknown };
    ev.reason = reason;
    window.dispatchEvent(ev);
  };

  it('a scene’s own uncaught error shows the game screen, never the engine card', () => {
    const { root, guard, engine } = setup();
    errorEvent({
      message: 'boom',
      filename: `${location.origin}/assets/index-abc.js`,
      error: ownError('boom'),
    });
    expect(guard.showing).toBe('crash');
    expect(engine.shown).toBe(false);
    expect(buttons(root)).toEqual([RELOAD, BACK]);
    engine.dispose();
  });

  it('an own unhandled rejection shows it too', () => {
    const { guard, engine } = setup();
    rejection(ownError('async boom'));
    expect(guard.showing).toBe('crash');
    engine.dispose();
  });

  it('benign errors show nothing', () => {
    const { root, guard, engine } = setup();
    errorEvent({ message: 'ResizeObserver loop completed with undelivered notifications.' });
    errorEvent({
      message: 'ResizeObserver loop limit exceeded',
      filename: `${location.origin}/x.js`,
    });
    errorEvent({
      message: 'x is not defined',
      filename: 'chrome-extension://abcdef/content.js',
      error: new ReferenceError('x is not defined'),
    });
    errorEvent({ message: 'Script error.', filename: '' });
    rejection(new DOMException('The user aborted a request.', 'AbortError'));
    rejection(new TypeError('Failed to fetch'));
    rejection('a string reason');
    rejection(ownError('stormwatch: hub unreachable'));
    expect(guard.showing).toBeNull();
    expect(card(root)).toBeNull();
    engine.dispose();
  });

  it('a stale chunk shows the update prompt', () => {
    const { guard, engine } = setup();
    rejection(new TypeError('Failed to fetch dynamically imported module: /assets/old-1.js'));
    expect(guard.showing).toBe('update');
    engine.dispose();
  });
});
