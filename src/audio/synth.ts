/**
 * Small builders over the engine synth (`SoundSpec` layers). Pure data, no audio context: the
 * bank is assembled from these and validated in Node.
 */
import type {
  Envelope,
  FilterSpec,
  Layer,
  NoiseColor,
  SoundSpec,
  Wave,
} from '@thunderclap-engine/engine/audio';

/** A struck envelope: fast attack, exponential fall to silence. */
export function hit(decay: number, attack = 0.002): Envelope {
  return { attack, decay, sustain: 0, release: 0.005, curve: 'exp' };
}

/** A swelled envelope: slow attack, exponential fall. */
export function swell(attack: number, decay: number): Envelope {
  return { attack, decay, sustain: 0, release: 0.01, curve: 'exp' };
}

/** Held flat for a loop. */
export const HOLD: Envelope = {
  attack: 0.005,
  decay: 0,
  sustain: 1,
  release: 0.01,
  curve: 'linear',
};

type Extra = Partial<Omit<Layer, 'source' | 'env'>>;

export function noise(color: NoiseColor, seed: number, env: Envelope, extra: Extra = {}): Layer {
  return { source: { type: 'noise', color, seed }, env, ...extra };
}

export function crackle(density: number, seed: number, env: Envelope, extra: Extra = {}): Layer {
  return { source: { type: 'crackle', density, seed }, env, ...extra };
}

export function tone(
  wave: Wave,
  freq: number,
  env: Envelope,
  extra: Extra & {
    freqEnd?: number;
    glide?: number;
    vibrato?: { rate: number; depth: number };
  } = {},
): Layer {
  const { freqEnd, glide, vibrato, ...rest } = extra;
  return {
    source: {
      type: 'osc',
      wave,
      freq,
      ...(freqEnd !== undefined ? { freqEnd, glide: glide ?? 0.1 } : {}),
      ...(vibrato ? { vibrato } : {}),
    },
    env,
    ...rest,
  };
}

/** An FM bell partial: `ratio` 1.4 to 3.5 for glass and iron. */
export function bell(
  freq: number,
  decay: number,
  extra: Extra & { ratio?: number; index?: number } = {},
): Layer {
  const { ratio = 2.76, index = 1.6, ...rest } = extra;
  return {
    source: { type: 'osc', wave: 'sine', freq, fm: { ratio, index, indexEnd: 0 } },
    env: hit(decay, 0.002),
    ...rest,
  };
}

export const lp = (freq: number, freqEnd?: number, q = 0.7): FilterSpec => ({
  type: 'lowpass',
  freq,
  q,
  ...(freqEnd !== undefined ? { freqEnd } : {}),
});
export const hp = (freq: number, q = 0.7): FilterSpec => ({ type: 'highpass', freq, q });
export const bp = (freq: number, q = 1, freqEnd?: number): FilterSpec => ({
  type: 'bandpass',
  freq,
  q,
  ...(freqEnd !== undefined ? { freqEnd } : {}),
});

/** Shift layers later by `t` seconds. */
export function at(t: number, layers: readonly Layer[]): Layer[] {
  return layers.map((l) => ({ ...l, start: (l.start ?? 0) + t }));
}

/** Length of a layer's envelope from its start (sustain 0 assumed unless a gate is given). */
export function layerEnd(l: Layer): number {
  const e = l.env;
  const body = l.gate !== undefined ? l.gate : e.attack + (e.hold ?? 0) + e.decay;
  return (l.start ?? 0) + body + e.release;
}

/** A one-shot whose duration covers every layer, plus a short tail. */
export function oneShot(layers: readonly Layer[], level = 0.8, tail = 0.05): SoundSpec {
  let end = 0;
  for (const l of layers) end = Math.max(end, layerEnd(l));
  return { duration: Math.ceil((end + tail) * 100) / 100, layers, normalize: level, channels: 2 };
}

/** A seamless loop of `duration` seconds. */
export function loopSpec(duration: number, layers: readonly Layer[], level = 0.6): SoundSpec {
  return { duration, layers, loop: { crossfade: 0.6 }, normalize: level, channels: 2 };
}
