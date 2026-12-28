// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../content/copy';
import {
  DEVICE_LOST_MARKER,
  deviceLossHandler,
  REBUILD_WINDOW_MS,
  type RebuildMemory,
  saveMemory,
  shouldRebuild,
} from './device-lost';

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

function fakeDoc(visible: boolean) {
  const listeners = new Set<() => void>();
  return {
    visibilityState: visible ? 'visible' : 'hidden',
    addEventListener: (_: string, fn: () => void) => {
      listeners.add(fn);
    },
    removeEventListener: (_: string, fn: () => void) => {
      listeners.delete(fn);
    },
    show() {
      this.visibilityState = 'visible';
      for (const fn of [...listeners]) fn();
    },
    listeners,
  };
}

describe('shouldRebuild', () => {
  it('rebuilds when never tried, or not lately; never without memory', () => {
    expect(shouldRebuild(0, 1000)).toBe(true);
    expect(shouldRebuild(1000, 1000 + REBUILD_WINDOW_MS)).toBe(true);
    expect(shouldRebuild(1000, 2000)).toBe(false);
    expect(shouldRebuild(null, 2000)).toBe(false);
    // A clock that went backwards is no reason to refuse.
    expect(shouldRebuild(5000, 1000)).toBe(true);
  });
});

describe('saveMemory', () => {
  it('remembers the last rebuild in the boot slot', () => {
    const storage = new MemoryStorage();
    const m = saveMemory(storage);
    expect(m.last()).toBe(0);
    expect(m.mark(1234)).toBe(true);
    expect(saveMemory(storage).last()).toBe(1234);
    expect([...Array(storage.length).keys()].map((i) => storage.key(i))).toContain(
      'thunderclap:squallwright:boot',
    );
  });
});

describe('deviceLossHandler', () => {
  // Every loss logs the marker; keep the test output quiet.
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  const memory = (last: number | null): RebuildMemory & { marks: number[] } => {
    const marks: number[] = [];
    return {
      marks,
      last: () => last,
      mark: (at) => {
        marks.push(at);
        return true;
      },
    };
  };

  it('flushes, then rebuilds once by a reload', () => {
    const root = rootEl();
    const flush = vi.fn();
    const reload = vi.fn();
    const mem = memory(0);
    const h = deviceLossHandler({
      root,
      flush,
      memory: mem,
      reload,
      now: () => 9e6,
      doc: fakeDoc(true),
    });
    h({ message: 'gpu hung' });
    expect(flush).toHaveBeenCalledOnce();
    expect(mem.marks).toEqual([9e6]);
    expect(reload).toHaveBeenCalledOnce();
    expect(root.dataset.scene).toBe('relighting');
    expect(root.textContent).toContain(t('boot.relighting.heading'));
    // A second call (the engine fires once, but be sure) does nothing more.
    h({});
    expect(reload).toHaveBeenCalledOnce();
  });

  it('waits for the player to come back before reloading a hidden page', () => {
    const root = rootEl();
    const reload = vi.fn();
    const doc = fakeDoc(false);
    deviceLossHandler({ root, flush: () => {}, memory: memory(0), reload, now: () => 9e6, doc })(
      {},
    );
    expect(reload).not.toHaveBeenCalled();
    doc.show();
    expect(reload).toHaveBeenCalledOnce();
    expect(doc.listeners.size).toBe(0);
  });

  it('shows the screen when lost again soon after a rebuild', () => {
    const root = rootEl();
    const reload = vi.fn();
    const h = deviceLossHandler({
      root,
      flush: () => {},
      memory: memory(9e6 - 1000),
      reload,
      now: () => 9e6,
      doc: fakeDoc(true),
    });
    h({ message: 'again' });
    expect(reload).not.toHaveBeenCalled();
    expect(root.dataset.scene).toBe('lost');
    expect(root.textContent).toContain(t('boot.lost.heading'));
    expect(root.textContent).toContain(t('boot.lost.body'));
    expect(root.textContent).toContain(t('boot.details', { detail: 'again' }));
    const btn = root.querySelector('button');
    // literal: screens.ts hard-codes this label (not in the copy table).
    expect(btn?.textContent).toBe('Reload');
    btn?.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows the screen, never loops, when nothing can be remembered', () => {
    const root = rootEl();
    const reload = vi.fn();
    const failing: RebuildMemory = { last: () => 0, mark: () => false };
    deviceLossHandler({ root, flush: () => {}, memory: failing, reload, doc: fakeDoc(true) })({});
    expect(reload).not.toHaveBeenCalled();
    expect(root.dataset.scene).toBe('lost');
  });

  it('a throwing flush still ends on a screen', () => {
    const root = rootEl();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    deviceLossHandler({
      root,
      flush: () => {
        throw new Error('quota');
      },
      memory: memory(null),
      reload: () => {},
      doc: fakeDoc(true),
    })({});
    expect(root.dataset.scene).toBe('lost');
  });

  it('logs the marker on every loss, so a test can tell this reload from the dev server', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const opts = { root: rootEl(), flush: () => {}, reload: () => {}, now: () => 9e6 };
    deviceLossHandler({ ...opts, memory: memory(0), doc: fakeDoc(true) })({ message: 'hung' });
    deviceLossHandler({ ...opts, memory: memory(0), doc: fakeDoc(false) })({});
    deviceLossHandler({ ...opts, memory: memory(9e6 - 1), doc: fakeDoc(true) })({});
    const lines = warn.mock.calls.map((c) => String(c[0]));
    expect(lines).toEqual([
      `${DEVICE_LOST_MARKER} rebuilding by a page reload (hung)`,
      `${DEVICE_LOST_MARKER} rebuilding by a page reload when shown (no message)`,
      `${DEVICE_LOST_MARKER} lost again: the lights-out screen stays (no message)`,
    ]);
  });

  it('replaces the engine screen rather than stacking on it', () => {
    const root = rootEl();
    const engine = document.createElement('div');
    engine.className = 'engine-msg';
    root.append(engine);
    deviceLossHandler({ root, flush: () => {}, memory: memory(null), doc: fakeDoc(true) })({});
    expect(root.querySelectorAll('.engine-msg')).toHaveLength(1);
    expect(root.querySelector('.sw-fallback')).not.toBeNull();
  });
});

describe('DEVICE_LOST_MARKER', () => {
  it('is the literal the e2e fixtures watch for', () => {
    const fixtures = readFileSync(join(process.cwd(), 'tests', 'e2e', 'fixtures.ts'), 'utf8');
    expect(fixtures).toContain(`export const DEVICE_LOST_MARKER = '${DEVICE_LOST_MARKER}';`);
  });
});
