// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionChoice, prefersReducedMotion, setMotionChoice } from './a11y/motion';
import {
  applySettings,
  DEFAULT_SETTINGS,
  haptic,
  isSettings,
  openSettings,
  progressKeys,
  readSettings,
  resetProgress,
  SETTING_FLAGS,
  SETTINGS_SAVE,
  updateSettings,
} from './settings';

const KEY = `thunderclap:${SETTINGS_SAVE.game}:${SETTINGS_SAVE.slot}`;

afterEach(() => {
  setMotionChoice('auto');
  const root = document.documentElement;
  root.style.removeProperty('--tc-text-scale');
  delete root.dataset.swText;
  delete root.dataset.swMotion;
});

describe('the slot guard (change27)', () => {
  it('turns down a wrong type in every field, a new one included', () => {
    const keys = new Set<string>([...Object.keys(DEFAULT_SETTINGS), ...SETTING_FLAGS, 'lang']);
    const loose = [...keys].filter((k) => isSettings({ ...DEFAULT_SETTINGS, [k]: 42 }));
    expect(loose, 'check these in isSettings (src/game/settings.ts)').toEqual([]);
  });
  it('takes an older slot that lacks a later on/off setting', () => {
    for (const k of SETTING_FLAGS) {
      const { [k]: _gone, ...older } = { ...DEFAULT_SETTINGS, [k]: true };
      expect(isSettings(older), k).toBe(true);
    }
  });
});

describe('settings persistence (settings20)', () => {
  it('starts at the defaults: motion follows the OS, normal text, haptics on', () => {
    const store = openSettings(new MemoryStorage());
    expect(readSettings(store)).toEqual({
      motion: 'auto',
      text: 'normal',
      haptics: true,
      difficulty: 'squall',
      seenPicker: false,
    });
    expect(DEFAULT_SETTINGS.motion).toBe('auto');
  });

  it('saves every change at once under the versioned settings key and reads it back', () => {
    const storage = new MemoryStorage();
    const store = openSettings(storage);
    updateSettings({ text: 'large', motion: 'reduce', haptics: false }, store, document);
    const raw = storage.getItem(KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).v).toBe(1);
    // A fresh page: a new store over the same storage.
    expect(readSettings(openSettings(storage))).toEqual({
      motion: 'reduce',
      text: 'large',
      haptics: false,
      difficulty: 'squall',
      seenPicker: false,
    });
  });

  it('difficulty20: keeps the level; a slot from before it reads Squall and keeps its choices', () => {
    const storage = new MemoryStorage();
    updateSettings({ difficulty: 'calm' }, openSettings(storage), document);
    expect(readSettings(openSettings(storage)).difficulty).toBe('calm');
    const old = new MemoryStorage();
    old.setItem(
      KEY,
      JSON.stringify({ v: 1, t: 1, d: { motion: 'reduce', text: 'large', haptics: false } }),
    );
    expect(readSettings(openSettings(old))).toEqual({
      motion: 'reduce',
      text: 'large',
      haptics: false,
      difficulty: 'squall',
      seenPicker: false,
    });
    expect(isSettings({ motion: 'auto', text: 'normal', haptics: true, difficulty: 'hard' })).toBe(
      false,
    );
  });

  it('drops a stored value of the wrong shape and falls back to the defaults', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, JSON.stringify({ v: 1, t: 1, d: { motion: 'wild' } }));
    expect(readSettings(openSettings(storage))).toEqual({ ...DEFAULT_SETTINGS });
    expect(isSettings({ motion: 'full', text: 'large', haptics: true })).toBe(true);
    expect(isSettings({ motion: 'full', text: 'huge', haptics: true })).toBe(false);
    expect(isSettings(null)).toBe(false);
  });
});

describe('applying settings', () => {
  it('sets the motion choice for code and CSS, and the text scale on the root', () => {
    applySettings(
      { motion: 'reduce', text: 'large', haptics: true, difficulty: 'squall', seenPicker: false },
      document,
    );
    expect(motionChoice()).toBe('reduce');
    expect(prefersReducedMotion()).toBe(true);
    const root = document.documentElement;
    expect(root.dataset.swMotion).toBe('reduce');
    expect(root.style.getPropertyValue('--tc-text-scale')).toBe('1.2');
    expect(root.dataset.swText).toBe('120');
    applySettings(
      { motion: 'full', text: 'normal', haptics: true, difficulty: 'squall', seenPicker: false },
      document,
    );
    expect(prefersReducedMotion()).toBe(false);
    expect(root.style.getPropertyValue('--tc-text-scale')).toBe('1');
    expect(root.dataset.swText).toBeUndefined();
  });

  it('buzzes only while haptics are on', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const store = openSettings(new MemoryStorage());
    haptic(18, store);
    expect(vibrate).toHaveBeenCalledWith(18);
    updateSettings({ haptics: false }, store, document);
    haptic(18, store);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe('reset progress', () => {
  it('empties the progress slots and keeps settings, audio, the HUD speed and the hub id', () => {
    const storage = new MemoryStorage();
    const g = 'thunderclap:squallwright:';
    const keep = [`${g}settings`, `${g}audio`, `${g}hud`, `${g}boot`, 'thunderclap:player'];
    const gone = [
      `${g}run`,
      `${g}run:meta`,
      `${g}run:backup`,
      `${g}daily`,
      `${g}tutorial`,
      `${g}intros`,
      `${g}story`,
      `${g}retry`,
      `${g}battles`,
      `${g}battles:meta`,
    ];
    for (const k of [...keep, ...gone]) storage.setItem(k, '{}');
    expect(progressKeys(storage).sort()).toEqual([...gone].sort());
    expect(resetProgress(storage).sort()).toEqual([...gone].sort());
    for (const k of gone) expect(storage.getItem(k)).toBeNull();
    for (const k of keep) expect(storage.getItem(k)).toBe('{}');
    expect(resetProgress(null)).toEqual([]);
  });

  it('difficulty20: asks "How stormy?" again, keeping every other setting', () => {
    const storage = new MemoryStorage();
    updateSettings(
      { difficulty: 'tempest', seenPicker: true, text: 'large' },
      openSettings(storage),
      document,
    );
    expect(readSettings(openSettings(storage)).seenPicker).toBe(true);
    resetProgress(storage);
    expect(readSettings(openSettings(storage))).toMatchObject({
      difficulty: 'tempest',
      text: 'large',
      seenPicker: false,
    });
    expect(isSettings({ motion: 'auto', text: 'normal', haptics: true, seenPicker: 'yes' })).toBe(
      false,
    );
  });
});
