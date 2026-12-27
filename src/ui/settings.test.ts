// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t, tList } from '../content/copy';
import { setMotionChoice } from '../game/a11y/motion';
import { openSettings as openStore, readSettings } from '../game/settings';
import {
  difficultyWords,
  LICENCES,
  openDifficultyPicker,
  openSettings,
  SETTINGS_WORDS,
} from './settings';

/** A panel stack that mounts into the body and closes by removing. */
function fakeStack() {
  const open: HTMLElement[] = [];
  return {
    open,
    push(o: { content: HTMLElement; onClose?: () => void }) {
      document.body.append(o.content);
      open.push(o.content);
      return {
        close() {
          o.content.remove();
          open.splice(open.indexOf(o.content), 1);
          o.onClose?.();
        },
      };
    },
  };
}

const q = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
  document.querySelector<T>(`[data-testid="${id}"]`);

afterEach(() => {
  document.body.replaceChildren();
  setMotionChoice('auto');
});

describe('the Settings screen (settings20)', () => {
  it('saves each choice as it is tapped', () => {
    const store = openStore(new MemoryStorage());
    const stack = fakeStack();
    openSettings({ stack, doc: document, from: 'pause', store });
    q('set-text-large')?.click();
    q('set-motion-reduce')?.click();
    expect(readSettings(store)).toMatchObject({ text: 'large', motion: 'reduce' });
    expect(q('set-text-large')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('set-text-normal')?.getAttribute('aria-pressed')).toBe('false');
    expect(document.documentElement.dataset.swText).toBe('120');
    q('set-done')?.click();
    expect(stack.open).toHaveLength(0);
  });

  it('from the title, drives sound and offers Reset progress behind an in-game ask', () => {
    const confirm = vi.fn(() => true);
    Object.defineProperty(window, 'confirm', { value: confirm, configurable: true });
    const storage = new MemoryStorage();
    const store = openStore(storage);
    let muted = false;
    const vols = { music: 0.5, sfx: 0.5 };
    const audio = {
      get muted() {
        return muted;
      },
      setMuted: (m: boolean) => {
        muted = m;
      },
      volume: (b: 'music' | 'sfx') => vols[b],
      setVolume: (b: 'music' | 'sfx', v: number) => {
        vols[b] = v;
      },
    };
    const onReset = vi.fn();
    const stack = fakeStack();
    openSettings({ stack, doc: document, from: 'title', audio, store, onReset });
    q('set-sound')?.click();
    expect(muted).toBe(true);
    const music = q<HTMLInputElement>('set-music') as HTMLInputElement;
    music.value = '20';
    music.dispatchEvent(new Event('input'));
    expect(vols.music).toBeCloseTo(0.2);
    q('set-reset')?.click();
    expect(q('reset-ask')?.textContent).toContain(SETTINGS_WORDS.resetTitle);
    q('reset-keep')?.click();
    expect(q('reset-ask')).toBeNull();
    expect(onReset).not.toHaveBeenCalled();
    q('set-reset')?.click();
    q('reset-confirm')?.click();
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('keeps sound and Reset off the pause copy (the pause sheet has its own sound)', () => {
    openSettings({ stack: fakeStack(), doc: document, from: 'pause', store: openStore(null) });
    expect(q('set-sound')).toBeNull();
    expect(q('set-reset')).toBeNull();
    expect(q('set-about')).toBeTruthy();
  });

  it('fix23a: the pause copy offers Language in a saved run, and says the run is kept', () => {
    const reload = vi.fn();
    const store = openStore(new MemoryStorage());
    openSettings({
      stack: fakeStack(),
      doc: document,
      from: 'pause',
      store,
      runSaved: true,
      onLanguage: reload,
    });
    expect(q('set-lang-es')).toBeTruthy();
    expect(document.body.textContent).toContain(SETTINGS_WORDS.languageNoteRun);
    q('set-lang-es')?.click();
    expect(readSettings(store)).toMatchObject({ lang: 'es' });
    expect(reload).toHaveBeenCalledOnce();
  });

  it('fix23a: no Language row mid-battle where a reload would lose the battle (a daily)', () => {
    openSettings({ stack: fakeStack(), doc: document, from: 'pause', store: openStore(null) });
    expect(q('set-lang-es')).toBeNull();
  });

  it('opens About with the build, credits, a privacy placeholder and every licence', () => {
    openSettings({ stack: fakeStack(), doc: document, from: 'pause', store: openStore(null) });
    q('set-about')?.click();
    const about = q('about') as HTMLElement;
    for (const line of tList('settings.creditLines')) expect(about.textContent).toContain(line);
    expect(q('about-version')?.textContent).toMatch(/^v/);
    expect(q('about-privacy')?.textContent).toBe(t('settings.privacyLine'));
    expect(document.querySelectorAll('[data-testid="about-licence"]')).toHaveLength(
      LICENCES.length,
    );
  });
});

describe('difficulty (difficulty20)', () => {
  it('Settings has a Calm / Squall / Tempest row, says when a change applies, and saves it', () => {
    const store = openStore(new MemoryStorage());
    openSettings({ stack: fakeStack(), doc: document, from: 'pause', store });
    const W = difficultyWords();
    expect(q('set-difficulty-squall')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('set-difficulty-note')?.textContent).toBe(`${W.levels.squall.line} ${W.change}`);
    q('set-difficulty-tempest')?.click();
    expect(readSettings(store)).toMatchObject({ difficulty: 'tempest', seenPicker: true });
    expect(q('set-difficulty-tempest')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('set-difficulty-squall')?.getAttribute('aria-pressed')).toBe('false');
    expect(q('set-difficulty-note')?.textContent).toContain(W.levels.tempest.line);
    expect(q('set-difficulty-note')?.textContent).toContain(W.change);
  });

  it('the picker lights the saved level, and one tap saves it and starts', () => {
    const store = openStore(new MemoryStorage());
    const stack = fakeStack();
    const onPick = vi.fn();
    const onBack = vi.fn();
    openDifficultyPicker({ stack, doc: document, store, onPick, onBack });
    const W = difficultyWords();
    expect(q('difficulty-picker')?.textContent).toContain(W.title);
    for (const id of ['calm', 'squall', 'tempest'] as const)
      expect(q(`difficulty-${id}`)?.textContent).toBe(`${W.levels[id].name}${W.levels[id].line}`);
    expect(q('difficulty-squall')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(q('difficulty-squall'));
    q('difficulty-calm')?.click();
    expect(onPick).toHaveBeenCalledWith('calm');
    expect(onBack).not.toHaveBeenCalled();
    expect(readSettings(store)).toMatchObject({ difficulty: 'calm', seenPicker: true });
    expect(stack.open).toHaveLength(0);
    // Next time Calm is the lit one.
    openDifficultyPicker({ stack, doc: document, store, onPick, onBack });
    expect(q('difficulty-calm')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('Back closes the picker without a pick', () => {
    const store = openStore(new MemoryStorage());
    const stack = fakeStack();
    const onPick = vi.fn();
    const onBack = vi.fn();
    openDifficultyPicker({ stack, doc: document, store, onPick, onBack });
    q('difficulty-back')?.click();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    expect(stack.open).toHaveLength(0);
    expect(readSettings(store)).toMatchObject({ difficulty: 'squall', seenPicker: false });
  });
});
