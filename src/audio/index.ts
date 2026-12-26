/**
 * C11 `AudioLayer`: procedural sound for the battle. No audio files: every sound is a synth
 * spec in `bank.ts`, rendered once into a buffer by the engine.
 *
 *   const audio = createAudio(ctx);   // defines the bank, starts rendering it
 *   audio.sync(state);                // starts the storm ambience and the region's theme
 *   const d = audio.play(events, state);
 *   audio.cue('select');
 *
 * Music: `music.ts` (the director) plays the score's themes (`score.ts`) with tension layers,
 * boss phases and stingers. See `README.md`.
 *
 * Mixing: the engine's buses. `music` (themes and stingers), `sfx` (events and the ambience) and `ui`
 * (cues) feed `master`. The mixer (volumes and mutes) persists through the engine save store
 * at `thunderclap:squallwright:audio`. Big events duck the music under its own bus-scale key.
 * Audio unlocks on the first gesture (the engine's `attach`, done by `createGame`).
 */
import { type AudioEngine, persistMixer, rng, type Voice } from '@thunderclap-engine/engine/audio';
import type { SwCtx } from '../game/engine';
import type { AudioLayer, CreateAudio } from '../game/view';
import type { AlmanacCard, GameEvent, GameState, RegionId, WeatherKind } from '../rules/types';
import { BANK, renderGroups } from './bank';
import { type BlowKind, bindBlows, blowPlays, STEP_WINDOW } from './blows';
import { type CuePlan, planCues, spreadLoud } from './cues';
import { MASTER_LIMITER, UI_OF_SFX } from './master';
import { AMB_LAYERS, type AmbLayer, ambienceMix, nextThunderIn, OPEN_CUTOFF } from './mix';
import { acquireDirector, type DirectorStats, releaseDirector, safeStarts } from './music';
import {
  bossThemeAhead,
  regionTheme,
  type StingerName,
  stingersFor,
  type ThemeId,
  tensionLevel,
  themeFor,
} from './score';
import { bindStings } from './stings';
import * as vol from './volume';

export { BANK } from './bank';
export { type Blow, type BlowKind, blow, blowPlays } from './blows';
export { planCues } from './cues';
export { MASTER_LIMITER, UI_OF_SFX } from './master';
export { ambienceMix } from './mix';
export { STINGERS, type StingerName, THEME_IDS, type ThemeId } from './score';
export { bindStings, type StingName, sting } from './stings';
export {
  getVolumes,
  setMasterVolume,
  setMusicVolume,
  setMuted,
  setSfxVolume,
  toggleMuted,
  type Volumes,
} from './volume';

export type UiCue = Parameters<AudioLayer['cue']>[0];
export type MixBus = 'master' | 'music' | 'sfx';

/** The save-store key the mixer persists under. */
export const MIXER_KEY = 'squallwright';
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
  /** Play a region's theme (outside a battle: the region map, a story screen). */
  setRegion(region: RegionId | null): void;
  /** Play a theme by id (`'title'` on the title screen), or null to let the music end. */
  setTheme(theme: ThemeId | null): void;
  /** The theme asked for (null: none). */
  readonly theme: ThemeId | null;
  /** Play a stinger on the music bus, `delay` seconds from now. */
  playStinger(name: StingerName, delay?: number): void;
  /** The tension the music is following now, 0..1. */
  readonly tension: number;
  /** What the music director is doing (dev). */
  musicStats(): DirectorStats;
}

const LIMITER_KEY = 'sw-limiter';

const tuned = new WeakSet<DynamicsCompressorNode>();
/** Retune the engine's limiter node (a new one comes with each new context). */
function tuneLimiter(engine: AudioEngine): void {
  const node = engine.limiter;
  if (!node || tuned.has(node)) return;
  tuned.add(node);
  const l = MASTER_LIMITER;
  node.threshold.value = l.threshold;
  node.knee.value = l.knee;
  node.ratio.value = l.ratio;
  node.attack.value = l.attack;
  node.release.value = l.release;
  engine.setBusScale('master', l.trim, 0, LIMITER_KEY);
}

const awake = new WeakSet<BaseAudioContext>();
/**
 * Keep every output bus rendering, once per context. Chrome advances a node's gain automation
 * only while the node has live input. The ui bus has input only while a tap plays, so a volume
 * change made between taps (Effects to 0) stayed frozen part-way, and the next tap sounded at the
 * old level (tests/e2e/music.spec.ts, "each volume at 0"). A started ConstantSourceNode at 0
 * into each bus is silent and keeps the bus live, so its gain reaches the slider's value.
 */
function keepBusesAwake(engine: AudioEngine): void {
  const ctx = engine.context;
  if (!ctx || awake.has(ctx) || typeof ctx.createConstantSource !== 'function') return;
  const buses = (['music', 'sfx', 'ui'] as const).map((b) => engine.busNode(b));
  if (buses.some((b) => !b)) return;
  awake.add(ctx);
  const zero = ctx.createConstantSource();
  zero.offset.value = 0;
  for (const b of buses) zero.connect(b!);
  zero.start();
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
    // The ui cues follow the Effects slider, so Effects at 0 is silent.
    engine.setVolume('ui', engine.settings.sfx.volume * UI_OF_SFX);
    tuneLimiter(engine);
    keepBusesAwake(engine);
    engine.onStateChange(() => {
      tuneLimiter(engine);
      keepBusesAwake(engine);
    });
  }
  for (const [name, d] of Object.entries(BANK)) {
    // Safe starts: a layer start a hair past a whole sample is a one-sample spike (music.ts).
    if (!engine.has(name)) engine.define(name, safeStarts(d.spec), { maxVoices: d.maxVoices ?? 4 });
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
  const director = acquireDirector(engine, seed + 1);
  // Juice stings from outside the event players (SAVED!, celebrate, rainOut).
  bindStings((name, delay, rate) => {
    if (!engine.has(name)) return;
    engine.play(name, {
      bus: BANK[name]?.bus ?? 'sfx',
      delay: delay > 0 ? delay : undefined,
      rate,
    });
  });
  // The board's blows (blows.ts), on the hit-stop's first frame. Equal blows close together
  // step up (D5): a chain climbs.
  let blowAt = Number.NEGATIVE_INFINITY;
  let blowKind: BlowKind | null = null;
  let blowStep = 0;
  const onBlow = (b: Parameters<Parameters<typeof bindBlows>[0]>[0]) => {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    blowStep = b.kind === blowKind && now - blowAt < STEP_WINDOW ? blowStep + 1 : 0;
    blowAt = now;
    blowKind = b.kind;
    for (const p of blowPlays(b, blowStep)) {
      if (!engine.has(p.sound)) continue;
      engine.play(p.sound, {
        bus: 'sfx',
        gain: p.gain,
        rate: p.rate * 2 ** (((rand() * 2 - 1) * 15) / 1200),
      });
    }
  };
  let unbindBlows = bindBlows(onBlow);
  let released = false;
  /** A layer used again after `dispose` holds the director again. */
  const hold = () => {
    if (!released) return;
    released = false;
    acquireDirector(engine);
    unbindBlows = bindBlows(onBlow);
  };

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
  let glass = Number.POSITIVE_INFINITY;
  let boss = false;
  let lastRegion: RegionId | null | undefined;
  /** Start times (s) of the loud onsets scheduled lately (cues.ts spreadLoud). */
  const loudAt: number[] = [];

  // Duck envelope: rises to the target, holds, then releases. Rates are duck units a second:
  // big events sink fast and come back slow; a wind-up (D4) sinks over its anticipation.
  let duckIn = 1 / DUCK_ATTACK;
  let duckOut = 1 / DUCK_RELEASE;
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
    director.setLevel(tensionLevel({ drownedActing: drownedTurn, glass, boss, manual: tension }));
  };

  const start = () => {
    if (started) return;
    started = true;
    if (ambOn) startAmbience();
  };

  /** The boss battle is next: render its theme now, while the reward screen is up. */
  const prepareAhead = (state: GameState) => {
    const ahead = musicOn ? bossThemeAhead(state) : null;
    if (ahead) void director.prepare(ahead);
  };

  const duck = (amount: number, shape?: CuePlan['duckShape']) => {
    if (amount <= 0) return;
    if (shape) {
      // A bigger duck already under way keeps its own shape.
      if (amount >= duckTarget) {
        duckIn = amount / Math.max(0.01, shape.attack);
        duckOut = amount / Math.max(0.01, shape.release);
        duckHold = shape.hold;
      }
    } else {
      duckIn = 1 / DUCK_ATTACK;
      duckOut = 1 / DUCK_RELEASE;
      duckHold = DUCK_HOLD;
    }
    duckTarget = Math.max(duckTarget, amount);
  };

  const layer: SwAudio = {
    engine,
    ready,

    sync(state: GameState) {
      hold();
      const region = state.run?.region;
      // `chooseRegion` has no event: a new region in the run is the cue.
      if (lastRegion !== undefined && region && region !== lastRegion && !state.battle)
        director.stinger('regionChosen');
      lastRegion = region ?? null;
      prepareAhead(state);
      const b = state.battle;
      if (!b) return;
      start();
      setCard(b.almanac.current);
      glass = b.phase === 'player' ? b.glass : Number.POSITIVE_INFINITY;
      boss = b.kind !== 'battle';
      if (b.phase !== 'player') drownedTurn = false;
      updateTension();
      const want = themeFor(state);
      if (want) director.setTheme(want);
    },

    play(events: readonly GameEvent[], state: GameState): number {
      if (events.length === 0) return 0;
      start();
      const plan = planCues(events, state, rand);
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      for (const p of spreadLoud(plan.plays, loudAt, now)) {
        const d = BANK[p.sound];
        engine.play(p.sound, {
          bus: d?.bus ?? 'sfx',
          delay: p.delay > 0 ? p.delay : undefined,
          gain: p.gain,
          rate: p.rate,
          pan: p.pan,
        });
      }
      duck(plan.duck, plan.duckShape);
      const stingers = stingersFor(events, state);
      for (const s of stingers) director.stinger(s.name, s.delay);
      // A stinger follows the big sfx; let the music bus come back up for it.
      if (stingers.length) duckHold = Math.min(duckHold, 0.2);
      for (const e of events) {
        if (e.type === 'weather' || e.type === 'almanacDraw') setCard(e.card);
        else if (e.type === 'step') {
          drownedTurn = e.step === 'drowned' || e.step === 'surface';
          updateTension();
        } else if (e.type === 'houseHit') {
          glass = e.glassAfter;
          updateTension();
        } else if (e.type === 'bossPhase') {
          // The Maelstrom breaks open: the Engine's theme, on the next bar.
          director.setTheme('engine');
        } else if (e.type === 'battleWon' || e.type === 'battleLost') {
          director.setTheme(null, 2);
          if (e.type === 'battleWon') prepareAhead(state);
        }
      }
      return plan.length;
    },

    update(dt: number) {
      director.update(dt);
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
        if (duckLevel < duckTarget) duckLevel = Math.min(duckTarget, duckLevel + dt * duckIn);
        else if (duckHold > 0) duckHold -= dt;
        else {
          duckTarget = 0;
          duckLevel = Math.max(0, duckLevel - dt * duckOut);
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
      unbindBlows();
      stopAmbience(0.8);
      if (!released) {
        released = true;
        releaseDirector(engine);
      }
      engine.clearBusScale('music', DUCK_KEY);
      started = false;
      weatherKey = '';
    },

    volume(bus: MixBus) {
      return engine.settings[bus].volume;
    },
    setVolume(bus: MixBus, volume: number) {
      if (bus === 'sfx') vol.setSfxVolume(engine, volume);
      else if (bus === 'music') vol.setMusicVolume(engine, volume);
      else vol.setMasterVolume(engine, volume);
    },
    get muted() {
      return engine.settings.master.muted;
    },
    setMuted(muted: boolean) {
      vol.setMuted(engine, muted);
    },
    toggleMute() {
      return vol.toggleMuted(engine);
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
      director.setEnabled(on);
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
    setRegion(region: RegionId | null) {
      hold();
      director.setTheme(region ? regionTheme(region) : null);
    },
    setTheme(theme: ThemeId | null) {
      hold();
      director.setTheme(theme);
    },
    get theme() {
      return director.wanted;
    },
    playStinger(name: StingerName, delay = 0) {
      director.stinger(name, delay);
    },
    get tension() {
      return director.level;
    },
    musicStats() {
      return director.stats();
    },
  };
  director.setEnabled(musicOn);
  // Stingers are small: render them once the bank is in.
  void ready.then(() => director.prepareStingers());
  return layer;
}

/** C11 factory: the battle scene's audio layer on the game's one engine. */
export const createAudio = ((ctx: SwCtx) => createAudioLayer(ctx.audio)) satisfies CreateAudio;

/** Keep the open-air cutoff visible to the dev scene. */
export { OPEN_CUTOFF };
