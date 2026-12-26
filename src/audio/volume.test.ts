import type { AudioEngine } from '@thunderclap-engine/engine/audio';
import { describe, expect, it } from 'vitest';
import { UI_OF_SFX } from './master';
import {
  getVolumes,
  setMasterVolume,
  setMusicVolume,
  setMuted,
  setSfxVolume,
  toggleMuted,
} from './volume';

/** A stand-in engine: the volume API only reads `settings` and calls the mixer setters. */
function fakeEngine() {
  const bus = (volume: number) => ({ volume, muted: false });
  const settings = { master: bus(0.8), music: bus(0.7), sfx: bus(0.9), ui: bus(0.8) } as Record<
    string,
    { volume: number; muted: boolean }
  >;
  return {
    settings,
    setVolume: (b: string, v: number) => {
      settings[b]!.volume = v;
    },
    setMuted: (b: string, m: boolean) => {
      settings[b]!.muted = m;
    },
    toggleMuted: (b: string) => {
      settings[b]!.muted = !settings[b]!.muted;
      return settings[b]!.muted;
    },
  } as unknown as AudioEngine & { settings: typeof settings };
}

describe('volume API', () => {
  it('reads the mixer', () => {
    expect(getVolumes(fakeEngine())).toEqual({ master: 0.8, music: 0.7, sfx: 0.9, muted: false });
  });

  it('clamps to 0..1 and treats NaN as 0', () => {
    const e = fakeEngine();
    setMusicVolume(e, 1.7);
    setMasterVolume(e, -1);
    expect(getVolumes(e)).toMatchObject({ master: 0, music: 1 });
    setMusicVolume(e, Number.NaN);
    expect(getVolumes(e).music).toBe(0);
  });

  it('Effects moves the taps with it, a fixed step under', () => {
    const e = fakeEngine();
    setSfxVolume(e, 0.5);
    expect(e.settings.sfx!.volume).toBe(0.5);
    expect(e.settings.ui!.volume).toBeCloseTo(0.5 * UI_OF_SFX);
    setSfxVolume(e, 0);
    expect(e.settings.ui!.volume).toBe(0);
  });

  it('mute is one master switch', () => {
    const e = fakeEngine();
    setMuted(e, true);
    expect(getVolumes(e).muted).toBe(true);
    expect(toggleMuted(e)).toBe(false);
    expect(getVolumes(e).muted).toBe(false);
  });
});
