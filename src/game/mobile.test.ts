// @vitest-environment happy-dom
import { MemoryStorage, saveKey } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  continueLabel,
  inBackground,
  keepSaved,
  onBackground,
  onForeground,
  onResize,
  orientationOf,
  RUN_SAVE,
  resetMobileForTests,
  savedRun,
  viewport,
} from './mobile';

afterEach(() => {
  resetMobileForTests();
  vi.restoreAllMocks();
});

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('orientation and viewport', () => {
  it('calls wider-than-tall landscape, and a square landscape too', () => {
    expect(orientationOf(844, 390)).toBe('landscape');
    expect(orientationOf(390, 844)).toBe('portrait');
    expect(orientationOf(500, 500)).toBe('landscape');
  });

  it('reports size, orientation and insets', () => {
    const v = viewport();
    expect(v.width).toBeGreaterThan(0);
    expect(v.height).toBeGreaterThan(0);
    expect(v.orientation).toBe(orientationOf(v.width, v.height));
    expect(v.insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('coalesces a burst of resizes into one call, and unsubscribes', async () => {
    const fn = vi.fn();
    const off = onResize(fn);
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('orientationchange'));
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]?.[0]).toMatchObject({ orientation: expect.any(String) });
    off();
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('lifecycle', () => {
  it('fires background once on hide (then pagehide), and foreground on return', () => {
    setVisibility('visible');
    const bg = vi.fn();
    const fg = vi.fn();
    const offBg = onBackground(bg);
    const offFg = onForeground(fg);
    setVisibility('hidden');
    window.dispatchEvent(new Event('pagehide'));
    expect(bg).toHaveBeenCalledTimes(1);
    expect(inBackground()).toBe(true);
    setVisibility('visible');
    window.dispatchEvent(new Event('pageshow'));
    expect(fg).toHaveBeenCalledTimes(1);
    expect(inBackground()).toBe(false);
    offBg();
    offFg();
    setVisibility('hidden');
    expect(bg).toHaveBeenCalledTimes(1);
    setVisibility('visible');
  });

  it('flushes a kept store on pagehide, and a throwing flush never stops another', () => {
    setVisibility('visible');
    const good = { flush: vi.fn(() => true) };
    const bad = {
      flush: vi.fn(() => {
        throw new Error('quota');
      }),
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const off1 = keepSaved(bad);
    const off2 = keepSaved(good);
    window.dispatchEvent(new Event('pagehide'));
    expect(bad.flush).toHaveBeenCalledTimes(1);
    expect(good.flush).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    window.dispatchEvent(new Event('pageshow'));
    off1();
    off2();
  });
});

describe('Continue', () => {
  const key = saveKey(RUN_SAVE.game, RUN_SAVE.slot);

  it('is null with no run saved, or with only another game or slot', () => {
    const s = new MemoryStorage();
    expect(savedRun(s)).toBeNull();
    s.setItem(saveKey('other-game', 'run'), '{}');
    s.setItem(saveKey(RUN_SAVE.game, 'settings'), '{}');
    expect(savedRun(s)).toBeNull();
    expect(savedRun(null)).toBeNull();
  });

  it('reports a saved run with the label and time from its sidecar', () => {
    const s = new MemoryStorage();
    s.setItem(key, '{}');
    expect(savedRun(s)).toEqual({ label: null, savedAt: 0 });
    s.setItem(
      `${key}:meta`,
      JSON.stringify({ v: 1, t: 1234, size: 2, label: 'Reedwater, battle 2 of 3' }),
    );
    const run = savedRun(s);
    expect(run).toEqual({ label: 'Reedwater, battle 2 of 3', savedAt: 1234 });
    expect(run && continueLabel(run)).toBe('Continue · Reedwater, battle 2 of 3');
  });

  it('still offers Continue when the sidecar is broken', () => {
    const s = new MemoryStorage();
    s.setItem(key, '{}');
    s.setItem(`${key}:meta`, '{not json');
    const run = savedRun(s);
    expect(run).toEqual({ label: null, savedAt: 0 });
    expect(run && continueLabel(run)).toBe('Continue');
  });
});

describe('page guards', () => {
  it('blocks the menu, selection and drags outside text fields, once', async () => {
    const { guardPage } = await import('./mobile');
    const off = guardPage();
    expect(guardPage()).toBe(off);
    const div = document.createElement('div');
    const input = document.createElement('input');
    document.body.append(div, input);
    for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
      const onDiv = new Event(type, { bubbles: true, cancelable: true });
      div.dispatchEvent(onDiv);
      expect(onDiv.defaultPrevented).toBe(true);
      const onInput = new Event(type, { bubbles: true, cancelable: true });
      input.dispatchEvent(onInput);
      expect(onInput.defaultPrevented).toBe(false);
    }
    off();
    const after = new Event('contextmenu', { bubbles: true, cancelable: true });
    div.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
    div.remove();
    input.remove();
  });
});
