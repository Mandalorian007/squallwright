import { AudioEngine } from '@thunderclap-engine/engine/audio';
import { createFakeAudioContext } from '@thunderclap-engine/engine/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import { createAudioLayer, MASTER_LIMITER, UI_OF_SFX } from './index';

const state = (kind: string | null, glass = 7) =>
  ({
    version: 1,
    run: null,
    battle: {
      width: 8,
      glass,
      glassMax: 7,
      phase: 'player',
      units: [],
      almanac: { current: kind ? { kind, wide: false } : null },
    },
  }) as unknown as GameState;

async function rig() {
  const fake = createFakeAudioContext();
  const engine = new AudioEngine({ createContext: () => fake.asAudioContext() });
  await fake.inGesture(() => engine.unlock());
  const layer = createAudioLayer(engine, 5);
  return { fake, engine, layer };
}

afterEach(() => vi.restoreAllMocks());

describe('audio layer', () => {
  it('defines every sound and plays a battle without errors', async () => {
    const err = vi.spyOn(console, 'error');
    const { engine, layer } = await rig();
    expect(engine.has('bolt.crack')).toBe(true);
    layer.sync(state('rain'));
    const events: GameEvent[] = [
      { type: 'strike', at: { x: 2, y: 2 }, source: 'bolt', from: null },
      { type: 'chain', from: { x: 2, y: 2 }, to: { x: 2, y: 3 }, depth: 1, jump: false },
    ];
    const d = layer.play(events, state('rain'));
    expect(d).toBeGreaterThanOrEqual(0);
    expect(d).toBeLessThan(1);
    for (let i = 0; i < 600; i++) layer.update(1 / 60);
    layer.cue('tap');
    layer.dispose();
    expect(err).not.toHaveBeenCalled();
  });

  it('big events duck the music, and it comes back', async () => {
    const { engine, layer } = await rig();
    const scale = vi.spyOn(engine, 'setBusScale');
    layer.sync(state('squall'));
    layer.play(
      [{ type: 'strike', at: { x: 0, y: 0 }, source: 'squall', from: null }],
      state('squall'),
    );
    for (let i = 0; i < 10; i++) layer.update(1 / 60);
    const down = scale.mock.calls.at(-1)!;
    expect(down[0]).toBe('music');
    expect(down[1]).toBeLessThan(0.7);
    for (let i = 0; i < 300; i++) layer.update(1 / 60);
    expect(scale.mock.calls.at(-1)![1]).toBe(1);
  });

  it('mixer levels and mute go through the engine', async () => {
    const { engine, layer } = await rig();
    layer.setVolume('music', 0.4);
    expect(engine.settings.music.volume).toBeCloseTo(0.4);
    expect(layer.toggleMute()).toBe(true);
    expect(layer.muted).toBe(true);
    layer.setMuted(false);
    expect(engine.settings.master.muted).toBe(false);
  });

  it('ambience and music toggle off and on', async () => {
    const { layer } = await rig();
    layer.sync(state('fog'));
    layer.setAmbience(false);
    layer.setMusic(false);
    expect(layer.ambienceOn).toBe(false);
    expect(layer.musicOn).toBe(false);
    layer.setAmbience(true);
    layer.setMusic(true);
    layer.setWeather('frost', true);
    for (let i = 0; i < 60; i++) layer.update(1 / 60);
  });

  it('the ui cues follow the Effects slider, so Effects at 0 silences them', async () => {
    const { engine, layer } = await rig();
    expect(engine.settings.ui.volume).toBeCloseTo(engine.settings.sfx.volume * UI_OF_SFX);
    layer.setVolume('sfx', 0);
    expect(engine.settings.ui.volume).toBe(0);
    layer.setVolume('sfx', 0.6);
    expect(engine.settings.ui.volume).toBeCloseTo(0.6 * UI_OF_SFX);
    // The default mix keeps its balance: sfx 0.9 puts the ui at its old 0.8.
    layer.setVolume('sfx', 0.9);
    expect(engine.settings.ui.volume).toBeCloseTo(0.8);
    layer.setVolume('music', 0);
    expect(engine.settings.ui.volume).toBeCloseTo(0.8);
  });

  it('retunes the master limiter, with a trim that keeps the level below the knee', async () => {
    const { engine } = await rig();
    const lim = engine.limiter!;
    expect(lim.threshold.value).toBe(MASTER_LIMITER.threshold);
    expect(lim.knee.value).toBe(MASTER_LIMITER.knee);
    expect(lim.ratio.value).toBe(MASTER_LIMITER.ratio);
    expect(lim.attack.value).toBe(MASTER_LIMITER.attack);
    expect(lim.release.value).toBe(MASTER_LIMITER.release);
  });

  it('keeps every output bus live, so a volume change between sounds lands (Effects 0 is silent)', async () => {
    const fake = createFakeAudioContext();
    const zero = { offset: { value: 1 }, connect: vi.fn(), start: vi.fn() };
    const ctx = Object.assign(fake.asAudioContext(), { createConstantSource: vi.fn(() => zero) });
    const engine = new AudioEngine({ createContext: () => ctx });
    await fake.inGesture(() => engine.unlock());
    createAudioLayer(engine, 5);
    createAudioLayer(engine, 6);
    // One silent source per context, into music, sfx and ui, started.
    expect(ctx.createConstantSource).toHaveBeenCalledTimes(1);
    expect(zero.offset.value).toBe(0);
    for (const b of ['music', 'sfx', 'ui'] as const)
      expect(zero.connect).toHaveBeenCalledWith(engine.busNode(b));
    expect(zero.start).toHaveBeenCalledTimes(1);
  });
});
