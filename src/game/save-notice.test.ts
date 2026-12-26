// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { LOST_SAVE_TEXT, showLostSaveNotice } from './save-notice';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('the lost-save notice', () => {
  it('says it gently, once, and goes by itself or on a tap', () => {
    const root = document.createElement('main');
    document.body.append(root);
    const timers: (() => void)[] = [];
    const setTimer = (fn: () => void) => timers.push(fn);
    showLostSaveNotice(root, { setTimer });
    showLostSaveNotice(root, { setTimer });
    const notes = root.querySelectorAll('.sw-save-notice');
    expect(notes).toHaveLength(1);
    expect(notes[0]?.getAttribute('role')).toBe('status');
    expect(notes[0]?.textContent).toBe(LOST_SAVE_TEXT);
    // Fade, then gone.
    timers.at(-1)?.();
    expect(root.querySelector<HTMLElement>('.sw-save-notice')?.dataset.leaving).toBe('true');
    timers.at(-1)?.();
    expect(root.querySelector('.sw-save-notice')).toBeNull();
    // A tap removes it at once.
    showLostSaveNotice(root, { setTimer });
    root.querySelector<HTMLElement>('.sw-save-notice')?.click();
    expect(root.querySelector('.sw-save-notice')).toBeNull();
  });
});
