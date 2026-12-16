/**
 * C11 `AudioLayer`: procedural sound for the battle. No audio files: every sound is a synth
 * spec in `bank.ts`, rendered once into a buffer by the engine.
 *
 *   const audio = createAudio(ctx);   // defines the bank, starts rendering it
 *   audio.sync(state);                // starts the storm ambience and the music bed
 *   const d = audio.play(events, state);
 *   audio.cue('select');
 *
 * Mixing: the engine's buses. `music` (the bed), `sfx` (events and the ambience) and `ui`
 * (cues) feed `master`. The mixer (volumes and mutes) persists through the engine save store
 * at `thunderclap:stormwright:audio`. Big events duck the music under its own bus-scale key.
 * Audio unlocks on the first gesture (the engine's `attach`, done by `createGame`).
 */
import { type AudioEngine, persistMixer, rng, type Voice } from '@thunderclap-engine/engine/audio';
import type { SwCtx } from '../game/engine';
import type { AudioLayer, CreateAudio } from '../game/view';
import type { AlmanacCard, GameEvent, GameState, WeatherKind } from '../rules/types';
import { BANK, renderGroups } from './bank';
import { planCues } from './cues';
import { AMB_LAYERS, type AmbLayer, ambienceMix, nextThunderIn, OPEN_CUTOFF } from './mix';
import { MusicBed } from './music';

export { BANK } from './bank';
export { planCues } from './cues';
export { ambienceMix } from './mix';

export type UiCue = Parameters<AudioLayer['cue']>[0];
export type MixBus = 'master' | 'music' | 'sfx';

/** The save-store key the mixer persists under. */
export const MIXER_KEY = 'stormwright';
const DUCK_KEY = 'sw-duck';
/** Music gain at full duck. */
const DUCK_DEPTH = 0.7;
const DUCK_ATTACK = 0.08;
const DUCK_HOLD = 0.6;
const DUCK_RELEASE = 1.4;

/** The audio layer plus the mixer and dev levers the HUD and the dev scene use. */
export interface SwAudio extends AudioLayer {
  readonly engine: AudioEngine;
  /** Resolves once every sound is rendered. */
  readonly ready: Promise<void>;
  volume(bus: MixBus): number;
  setVolume(bus: MixBus, volume: number): void;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  /** Flip the master mute; returns the new state. */
  toggleMute(): boolean;
  setAmbience(on: boolean): void;
  setMusic(on: boolean): void;
  readonly ambienceOn: boolean;
  readonly musicOn: boolean;
  /** Set the weather the ambience follows, without a state (dev). */
  setWeather(kind: WeatherKind | null, wide?: boolean): void;
  /** Play one bank sound by name (dev). */
  sound(name: string, opts?: { gain?: number; rate?: number; pan?: number }): void;
  /** Music tension 0..1 (the scene may set it; play/sync also do). */
  setTension(t: number): void;
}

const bound = new WeakSet<AudioEngine>();

/** Define the bank, persist the mixer and set the room, once per engine. */
function setup(engine: AudioEngine): Promise<void> {
  if (!bound.has(engine)) {
    bound.add(engine);
    try {
      persistMixer(engine, { game: MIXER_KEY });
    } catch (err) {
      console.warn('[audio] mixer not persisted', err);
    }
    // An open fen in the rain: a long, dark tail.
    engine.setReverb({ seconds: 2.6, decay: 3.2, seed: 11, damping: 0.55 });
    engine.setReverbSend('sfx', 0.22);
    engine.setReverbSend('music', 0.35);
    engine.setReverbSend('ui', 0);
  }
  for (const [name, d] of Object.entries(BANK)) {
    if (!engine.has(name)) engine.define(name, d.spec, { maxVoices: d.maxVoices ?? 4 });
  }
  return prepareAll(engine);
}

const prepared = new WeakMap<AudioEngine, Promise<void>>();

/** Render group by group, yielding between groups so a frame can run. */
function prepareAll(engine: AudioEngine): Promise<void> {
  const cached = prepared.get(engine);
  if (cached) return cached;
  const p = (async () => {
    if (engine.state === 'unavailable' || typeof OfflineAudioContext === 'undefined') return;
    for (const names of renderGroups()) {
      await engine.prepare(names);
      await new Promise((r) => setTimeout(r, 0));
    }
  })().catch((err: unknown) => {
    console.warn('[audio] render failed', err);
  });
  prepared.set(engine, p);
  return p;
}

export function createAudioLayer(engine: AudioEngine, seed = 1): SwAudio {
  const ready = setup(engine);
  const rand = rng(seed);
  const bed = new MusicBed(engine, seed + 1);

  const amb: Record<AmbLayer, Voice | null> = {
    rain: null,
    downpour: null,
    sea: null,
    wind: null,
    frost: null,
  };
  let ambOn = true;
  let musicOn = true;
  let started = false;
  let weatherKey = '';
  let mix = ambienceMix(null);
  let toThunder = nextThunderIn(mix.thunderPerMinute, rand());
  let tension = 0;
  let drownedTurn = false;
  let lowGlass = false;

  // Duck envelope: rises fast to the target, holds, then releases.
  let duckLevel = 0;
  let duckTarget = 0;
  let duckHold = 0;
  let duckWritten = 1;

  const startAmbience = () => {
    for (const k of AMB_LAYERS) {
      if (amb[k]) continue;
      amb[k] = engine.loop(`amb.${k}`, { bus: 'sfx', gain: 0, fadeIn: 0 });
    }
    applyMix(3);
  };
  const stopAmbience = (fade = 1.5) => {
    for (const k of AMB_LAYERS) {
      amb[k]?.stop(fade);
      amb[k] = null;
    }
  };
  const applyMix = (ramp: number) => {
    for (const k of AMB_LAYERS) {
      const v = amb[k];
      if (!v) continue;
      v.setGain(mix.gains[k], ramp);
      v.filter('lowpass', { cutoff: mix.cutoff, ramp });
    }
  };
  const setWeather = (kind: WeatherKind | null, wide = false) => {
    const key = `${kind ?? 'none'}:${wide ? 1 : 0}`;
    if (key === weatherKey) return;
    weatherKey = key;
    mix = ambienceMix(kind, wide);
    toThunder = Math.min(toThunder, nextThunderIn(mix.thunderPerMinute, rand()));
    applyMix(2.5);
  };
  const setCard = (card: AlmanacCard | null) => setWeather(card?.kind ?? null, card?.wide ?? false);

  const updateTension = () => {
    const next = Math.max(drownedTurn ? 0.8 : 0, lowGlass ? 0.7 : 0, tension);
    bed.setTension(next);
  };

  const start = () => {
    if (started) return;
    started = true;
    if (ambOn) startAmbience();
    if (musicOn) bed.start();
  };

  const duck = (amount: number) => {
    if (amount <= 0) return;
    duckTarget = Math.max(duckTarget, amount);
    duckHold = DUCK_HOLD;
  };

  const layer: SwAudio = {
    engine,
    ready,

    sync(state: GameState) {
      const b = state.battle;
      if (!b) return;
      start();
      setCard(b.almanac.current);
      lowGlass = b.glass <= 2 && b.phase === 'player';
      if (b.phase !== 'player') drownedTurn = false;
      updateTension();
    },

    play(events: readonly GameEvent[], state: GameState): number {
      if (events.length === 0) return 0;
      start();
      const plan = planCues(events, state, rand);
      for (const p of plan.plays) {
        const d = BANK[p.sound];
        engine.play(p.sound, {
          bus: d?.bus ?? 'sfx',
          delay: p.delay > 0 ? p.delay : undefined,
          gain: p.gain,
          rate: p.rate,
          pan: p.pan,
        });
      }
      duck(plan.duck);
      for (const e of events) {
        if (e.type === 'weather' || e.type === 'almanacDraw') setCard(e.card);
        else if (e.type === 'step') {
          drownedTurn = e.step === 'drowned' || e.step === 'surface';
          updateTension();
        } else if (e.type === 'houseHit') {
          lowGlass = e.glassAfter <= 2;
          updateTension();
        } else if (e.type === 'battleWon' || e.type === 'battleLost') {
          bed.stop(3);
        }
      }
      return plan.length;
    },

    update(dt: number) {
      bed.update(dt);
      // Distant thunder under the ambience.
      if (started && ambOn && engine.state === 'running') {
        toThunder -= dt;
        if (toThunder <= 0) {
          engine.play(rand() < 0.5 ? 'thunder.far.a' : 'thunder.far.b', {
            bus: 'sfx',
            gain: 0.25 + rand() * 0.3,
            rate: 0.8 + rand() * 0.25,
            pan: (rand() * 2 - 1) * 0.8,
          });
          toThunder = nextThunderIn(mix.thunderPerMinute, rand());
        }
      }
      // Music duck envelope.
      if (duckTarget > 0 || duckLevel > 0) {
        if (duckLevel < duckTarget) duckLevel = Math.min(duckTarget, duckLevel + dt / DUCK_ATTACK);
        else if (duckHold > 0) duckHold -= dt;
        else {
          duckTarget = 0;
          duckLevel = Math.max(0, duckLevel - dt / DUCK_RELEASE);
        }
        const g = 1 - DUCK_DEPTH * duckLevel;
        if (Math.abs(g - duckWritten) > 0.01 || (duckLevel === 0 && duckWritten !== 1)) {
          duckWritten = duckLevel === 0 ? 1 : g;
          engine.setBusScale('music', duckWritten, 0.03, DUCK_KEY);
        }
      }
    },

    cue(name: UiCue) {
      engine.play(`ui.${name}`, { bus: 'ui', rate: 2 ** (((rand() * 2 - 1) * 20) / 1200) });
    },

    dispose() {
      stopAmbience(0.8);
      bed.stop(0.8);
      engine.clearBusScale('music', DUCK_KEY);
      started = false;
      weatherKey = '';
    },

    volume(bus: MixBus) {
      return engine.settings[bus].volume;
    },
    setVolume(bus: MixBus, volume: number) {
      engine.setVolume(bus, Math.max(0, Math.min(1, volume)));
    },
    get muted() {
      return engine.settings.master.muted;
    },
    setMuted(muted: boolean) {
      engine.setMuted('master', muted);
    },
    toggleMute() {
      return engine.toggleMuted('master');
    },

    get ambienceOn() {
      return ambOn;
    },
    get musicOn() {
      return musicOn;
    },
    setAmbience(on: boolean) {
      ambOn = on;
      if (!started) return;
      if (on) startAmbience();
      else stopAmbience();
    },
    setMusic(on: boolean) {
      musicOn = on;
      if (!started) return;
      if (on) bed.start();
      else bed.stop();
    },
    setWeather(kind, wide) {
      start();
      setWeather(kind, wide);
    },
    sound(name, opts = {}) {
      const d = BANK[name];
      engine.play(name, { bus: d?.bus ?? 'sfx', ...opts });
    },
    setTension(t: number) {
      tension = t;
      updateTension();
    },
  };
  return layer;
}

/** C11 factory: the battle scene's audio layer on the game's one engine. */
export const createAudio = ((ctx: SwCtx) => createAudioLayer(ctx.audio)) satisfies CreateAudio;

/** Keep the open-air cutoff visible to the dev scene. */
export { OPEN_CUTOFF };
