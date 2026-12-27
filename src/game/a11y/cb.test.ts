// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it } from 'vitest';
import { lin } from '../../render/colors';
import { threatSignal } from '../../render/overlays';
import { applySettings, isSettings, openSettings, readSettings, updateSettings } from '../settings';
import {
  colourBlind,
  onColourBlind,
  setColourBlind,
  THREAT_CB,
  THREAT_STD,
  threatHues,
} from './cb';
import { deltaE, simulate } from './colour';

afterEach(() => {
  setColourBlind(false, document);
  const root = document.documentElement;
  root.style.removeProperty('--tc-text-scale');
  delete root.dataset.swText;
});

describe('a11y23 colour-blind setting', () => {
  it('round-trips through the settings slot, with larger text, and an old slot reads off', () => {
    const storage = new MemoryStorage();
    updateSettings({ colourBlind: true, text: 'larger' }, openSettings(storage), document);
    expect(readSettings(openSettings(storage))).toMatchObject({
      colourBlind: true,
      text: 'larger',
    });
    expect(isSettings({ motion: 'auto', text: 'normal', haptics: true })).toBe(true);
    expect(isSettings({ motion: 'auto', text: 'normal', haptics: true, colourBlind: 1 })).toBe(
      false,
    );
    expect(isSettings({ motion: 'auto', text: 'huge', haptics: true })).toBe(false);
    expect(readSettings(openSettings(new MemoryStorage())).colourBlind).toBeUndefined();
  });

  it('applies live: the root mark, the 130 % scale, the module state and its listeners', () => {
    const seen: boolean[] = [];
    const off = onColourBlind((on) => seen.push(on));
    const base = readSettings(openSettings(new MemoryStorage()));
    applySettings({ ...base, colourBlind: true, text: 'larger' }, document);
    expect(document.documentElement.dataset.swCb).toBe('on');
    expect(document.documentElement.dataset.swText).toBe('130');
    expect(document.getElementById('sw-cb-style')?.textContent).toContain(THREAT_CB.mark);
    expect(colourBlind()).toBe(true);
    expect(threatHues()).toBe(THREAT_CB);
    applySettings({ ...base, colourBlind: false }, document);
    expect(document.documentElement.dataset.swCb).toBeUndefined();
    expect(threatHues()).toBe(THREAT_STD);
    expect(seen).toEqual([true, false]);
    off();
  });

  it('swaps the board threat colour in place, and back', () => {
    const sig = threatSignal();
    expect(Array.from(sig)).toEqual(lin(THREAT_STD.mark));
    setColourBlind(true);
    expect(threatSignal()).toBe(sig); // the same array, repainted
    expect(Array.from(sig)).toEqual(lin(THREAT_CB.mark));
    setColourBlind(false);
    expect(Array.from(sig)).toEqual(lin(THREAT_STD.mark));
  });

  it('the colour-blind threat stays far from the gold, grass and roofs under both dichromacies', () => {
    const yellows = ['#ffcf33', '#ffc83d', '#7fb26e', '#56704f', '#d9534f'];
    for (const cvd of ['deuteranopia', 'protanopia'] as const) {
      const cb = simulate(THREAT_CB.mark, cvd);
      const std = simulate(THREAT_STD.mark, cvd);
      for (const y of yellows) {
        const yy = simulate(y, cvd);
        expect(deltaE(cb, yy), `${cvd} vs ${y}`).toBeGreaterThan(40);
        // The point of the setting: the standard crimson sits much closer to them.
        expect(deltaE(cb, yy)).toBeGreaterThan(deltaE(std, yy));
      }
    }
  });
});
