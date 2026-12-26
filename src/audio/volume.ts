/**
 * The volume API for a settings screen (audiopass). Works on the game's one engine (`ctx.audio`),
 * so a screen outside a battle needs no audio layer. Every change persists through the engine's
 * mixer store (`persistMixer`, index.ts), and the ui bus (taps) follows the Effects volume.
 *
 *   setMusicVolume(ctx.audio, 0.5);   // 0..1
 *   setSfxVolume(ctx.audio, 0.8);     // Effects: events, ambience and the taps
 *   setMuted(ctx.audio, true);        // everything, one switch
 *   getVolumes(ctx.audio)             // { master, music, sfx, muted }
 */
import type { AudioEngine } from '@thunderclap-engine/engine/audio';
import { UI_OF_SFX } from './master';

const clamp = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

export function getVolumes(engine: AudioEngine): Volumes {
  const s = engine.settings;
  return {
    master: s.master.volume,
    music: s.music.volume,
    sfx: s.sfx.volume,
    muted: s.master.muted,
  };
}

export function setMasterVolume(engine: AudioEngine, v: number): void {
  engine.setVolume('master', clamp(v));
}

export function setMusicVolume(engine: AudioEngine, v: number): void {
  engine.setVolume('music', clamp(v));
}

/** Effects: the sfx bus, and the ui bus a fixed step under it (Effects at 0 is silent). */
export function setSfxVolume(engine: AudioEngine, v: number): void {
  const x = clamp(v);
  engine.setVolume('sfx', x);
  engine.setVolume('ui', x * UI_OF_SFX);
}

export function setMuted(engine: AudioEngine, muted: boolean): void {
  engine.setMuted('master', muted);
}

/** Flip the master mute; returns the new state. */
export function toggleMuted(engine: AudioEngine): boolean {
  return engine.toggleMuted('master');
}
