import { AudioEngine } from '@thunderclap-engine/engine/audio';
import { createFakeAudioContext } from '@thunderclap-engine/engine/testing';
import { describe, expect, it } from 'vitest';
import {
  acquireDirector,
  MusicDirector,
  primeStinger,
  primeTheme,
  releaseDirector,
  type ThemeBuffers,
} from './music';
import { themeStems } from './orchestra';
import { beatSec, LEVEL, loopSec, melodyNotes, THEMES, type ThemeId } from './score';

/** A stand-in buffer with the shape the engine reads. */
function fakeBuffer(seconds: number, channels = 1): AudioBuffer {
  const sampleRate = 22050;
  const length = Math.round(seconds * sampleRate);
  return {
    duration: length / sampleRate,
    length,
    sampleRate,
    numberOfChannels: channels,
    getChannelData: () => new Float32Array(length),
  } as unknown as AudioBuffer;
}

function fakeTheme(id: ThemeId): ThemeBuffers {
  const t = THEMES[id];
  const notes = new Map<number, AudioBuffer>();
  for (const m of melodyNotes(t)) {
    notes.set(m * 2, fakeBuffer(1));
    notes.set(m * 2 + 1, fakeBuffer(2));
  }
  return {
    stems: themeStems(t).map((s) => ({ key: s.key, buffer: fakeBuffer(loopSec(t), 2) })),
    notes,
  };
}

async function rig() {
  const fake = createFakeAudioContext();
  const engine = new AudioEngine({ createContext: () => fake.asAudioContext() });
  await fake.inGesture(() => engine.unlock());
  fake.advance(5);
  for (const id of ['reedwater', 'rime-fens', 'maelstrom', 'engine'] as const)
    primeTheme(engine, id, fakeTheme(id));
  const d = new MusicDirector(engine, 3);
  /** Run `seconds` of frames. */
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      fake.advance(1 / 60);
      d.update(1 / 60);
    }
  };
  return { fake, engine, d, run };
}

describe('music director', () => {
  it('starts a theme with its bed and tiers', async () => {
    const { d, run } = await rig();
    d.setTheme('reedwater');
    run(0.1);
    const s = d.stats();
    expect(s.theme).toBe('reedwater');
    expect(s.stems).toBe(4);
  });

  it('plays melody phrases, never more than the voice cap at once', async () => {
    const { d, run, fake } = await rig();
    d.setTheme('rime-fens');
    let max = 0;
    const before = fake.played.length;
    for (let i = 0; i < 60; i++) {
      run(0.5);
      max = Math.max(max, d.stats().melodyVoices);
    }
    // 30 s at 60 bpm: several phrases.
    expect(fake.played.length - before).toBeGreaterThan(4 + 6);
    expect(max).toBeLessThanOrEqual(4);
  });

  it('changes tension on the beat, not between beats', async () => {
    const { d, run } = await rig();
    d.setTheme('reedwater');
    run(0.1);
    const bps = beatSec(THEMES.reedwater);
    d.setLevel(LEVEL.dire);
    expect(d.stats().tier).toBe('dire');
    // Within a beat the engine's intensity has moved to the new level.
    run(bps + 0.05);
    const s = d.stats();
    expect(s.level).toBe(LEVEL.dire);
  });

  it('a theme change waits for the beat and crossfades (both themes play during the fade)', async () => {
    const { d, run } = await rig();
    d.setTheme('reedwater');
    run(1);
    d.setTheme('rime-fens');
    expect(d.theme).toBe('reedwater');
    run(beatSec(THEMES.reedwater) + 0.05);
    expect(d.theme).toBe('rime-fens');
    expect(d.stats().stems).toBe(4);
    expect(d.stats().fading).toBe(1);
    run(4);
    expect(d.stats().fading).toBe(0);
  });

  it('the boss phase moves to the Engine on the bar', async () => {
    const { d, run, fake } = await rig();
    d.setTheme('maelstrom');
    run(0.3);
    d.setTheme('engine');
    const bar = THEMES.maelstrom.beatsPerBar * beatSec(THEMES.maelstrom);
    const t0 = fake.currentTime;
    let switched = -1;
    for (let i = 0; i < 400 && switched < 0; i++) {
      run(1 / 60);
      if (d.theme === 'engine') switched = fake.currentTime;
    }
    // On the next bar line of the grid that started at 5 s (within a frame).
    const since = switched - 5;
    expect(switched - t0).toBeLessThanOrEqual(bar + 0.05);
    expect(Math.abs(since / bar - Math.round(since / bar)) * bar).toBeLessThan(0.04);
  });

  it('a theme that is still rendering keeps the old one playing', async () => {
    const { d, run } = await rig();
    d.setTheme('reedwater');
    run(0.5);
    d.setTheme('drowned-bay'); // not primed, and Node cannot render
    run(3);
    expect(d.theme).toBe('reedwater');
  });

  it('null ends the theme with a fade; disabling and enabling resumes it', async () => {
    const { d, run } = await rig();
    d.setTheme('reedwater');
    run(0.5);
    d.setEnabled(false);
    run(0.1);
    expect(d.theme).toBeNull();
    d.setEnabled(true);
    run(0.1);
    expect(d.theme).toBe('reedwater');
    d.setTheme(null);
    run(0.1);
    expect(d.theme).toBeNull();
    run(4);
    expect(d.stats().stems).toBe(0);
    expect(d.stats().fading).toBe(0);
  });

  it('stays silent and quiet while locked', async () => {
    const fake = createFakeAudioContext();
    const engine = new AudioEngine({ createContext: () => fake.asAudioContext() });
    primeTheme(engine, 'reedwater', fakeTheme('reedwater'));
    const d = new MusicDirector(engine, 1);
    d.setTheme('reedwater');
    for (let i = 0; i < 60; i++) d.update(1 / 60);
    expect(d.theme).toBeNull();
    await fake.inGesture(() => engine.unlock());
    d.update(1 / 60);
    expect(d.theme).toBe('reedwater');
  });

  it('one stinger asked twice while it rings plays once', async () => {
    const { d, run, fake, engine } = await rig();
    primeStinger(engine, 'regionChosen', fakeBuffer(3.2, 2));
    primeStinger(engine, 'glassMended', fakeBuffer(3.4, 2));
    const before = fake.played.length;
    // The run scene and the layer's sync both tell of the same region choice.
    d.stinger('regionChosen');
    d.stinger('regionChosen');
    run(0.5);
    d.stinger('regionChosen', 0.2);
    expect(fake.played.length - before).toBe(1);
    // A different stinger still plays, and the same one plays again once it has rung out.
    d.stinger('glassMended');
    expect(fake.played.length - before).toBe(2);
    run(3);
    d.stinger('regionChosen');
    expect(fake.played.length - before).toBe(3);
  });

  it('a theme from silence waits for a ringing stinger, then fades in', async () => {
    const { d, run, engine } = await rig();
    primeStinger(engine, 'battleWon', fakeBuffer(3.2, 2));
    d.stinger('battleWon');
    d.setTheme('reedwater');
    run(1);
    expect(d.stats().theme).toBeNull();
    run(2);
    expect(d.stats().theme).toBe('reedwater');
  });

  it('one director per engine, shared by layers', async () => {
    const { engine } = await rig();
    const a = acquireDirector(engine);
    const b = acquireDirector(engine);
    expect(a).toBe(b);
    releaseDirector(engine);
    releaseDirector(engine);
  });
});
