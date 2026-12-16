/**
 * The orchestra: each instrument of the score as engine synth layers, and the specs the
 * director renders (looping stems, melody notes, stingers). Pure data plus two small sample
 * helpers (`wrapTail`, `levelTo`), all tested in Node.
 *
 * Stems are rendered at 22.05 kHz (the timbres are dark, far-off and lowpassed, and it halves
 * memory and render time) and longer than their loop; the overhang is folded back onto the
 * head (`wrapTail`), so notes that ring across the loop point carry on into the next pass.
 */
import {
  type Envelope,
  type Layer,
  loopSafeFreq,
  midiToHz,
  type SoundSpec,
} from '@thunderclap-engine/engine/audio';
import {
  beatSec,
  loopSec,
  type NoteEv,
  STINGER_BEAT,
  STINGER_LENGTH,
  STINGER_NOTES,
  type StingerName,
  type Theme,
  type Tier,
  type VoiceId,
} from './score';
import { bell, bp, formant, hit, hp, layerEnd, lp, noise, tone, type Vowel } from './synth';

/** Sample rate of every rendered music buffer. */
export const MUSIC_RATE = 22050;
/** Highest frequency any layer may use (below Nyquist with room). */
const TOP = MUSIC_RATE / 2 - 600;
const clampF = (f: number) => Math.min(TOP, Math.max(20, f));

/** Peak levels each rendered buffer is normalised to. The music bus then sits under sfx. */
export const LEVELS = { bed: 0.18, tier: 0.18, note: 0.2, stinger: 0.35 } as const;

/** A sustained envelope with a gate (note-off at `gate`). */
const sus = (attack: number, release: number, sustain = 0.85, decay = 0.2): Envelope => ({
  attack,
  decay,
  sustain,
  release,
  curve: 'exp',
});

/** Linear in and out, equal lengths: a held note that crossfades with itself at the loop seam. */
const seam = (x: number): Envelope => ({
  attack: x,
  decay: 0,
  sustain: 1,
  release: x,
  curve: 'linear',
});

export interface NoteOpts {
  /** Seconds from the spec start. */
  start: number;
  /** Seconds the note is held (its gate). */
  dur: number;
  gain: number;
  pan: number;
  /**
   * Set when the note spans a whole loop of this many seconds: frequencies snap to whole
   * cycles and the envelope crossfades with itself, so the loop has no seam.
   */
  loopLen?: number;
}

/**
 * One note of an instrument as synth layers. Every voice keeps its layers inside
 * `start + dur + 3` seconds.
 */
export function voiceLayers(voice: VoiceId, midi: number, o: NoteOpts): Layer[] {
  const f = midiToHz(midi);
  const g = o.gain;
  const start = o.start;
  const pan = o.pan;
  const L = o.loopLen;
  const snap = (x: number) => (L ? loopSafeFreq(x, L) : x);
  const xf = Math.min(1.5, o.dur / 4);
  switch (voice) {
    case 'drone': {
      const env = L ? seam(xf) : sus(0.4, 0.9, 1, 0);
      const gate = L ? o.dur : o.dur;
      return [
        tone('sawtooth', snap(f), env, {
          start,
          gate,
          filter: lp(clampF(Math.min(700, f * 4))),
          gain: 0.18 * g,
          tremolo: { rate: snap(0.125), depth: 0.3 },
          pan: -0.2 + pan,
        }),
        tone('triangle', snap(f * 1.003), env, {
          start,
          gate,
          gain: 0.3 * g,
          tremolo: { rate: snap(0.0625 * 3), depth: 0.25 },
          pan: 0.2 + pan,
        }),
      ];
    }
    case 'pad': {
      const env = L ? seam(xf) : sus(Math.min(1.2, o.dur / 3), 1.2, 0.8, 0.6);
      return [
        tone('sine', snap(f), env, { start, gate: o.dur, gain: 0.22 * g, pan }),
        tone('triangle', snap(f * 2.001), env, {
          start,
          gate: o.dur,
          gain: 0.06 * g,
          filter: lp(clampF(1400)),
          pan: -pan,
        }),
      ];
    }
    case 'reed': {
      const env = sus(0.09, 0.45, 0.7, 0.35);
      return [
        tone('sawtooth', f, env, {
          start,
          gate: o.dur,
          filter: lp(clampF(f * 3.5)),
          vibrato: { rate: 5, depth: 9 },
          gain: 0.3 * g,
          pan,
        }),
        tone('square', f * 1.002, env, {
          start,
          gate: o.dur,
          filter: lp(clampF(f * 2.5)),
          gain: 0.14 * g,
          pan,
        }),
        tone('sine', f / 2, env, { start, gate: o.dur, gain: 0.2 * g, pan }),
      ];
    }
    case 'pluck':
      return [
        tone('triangle', f, hit(Math.min(2.2, 0.6 + o.dur * 0.4)), {
          start,
          filter: lp(clampF(f * 6)),
          gain: 0.5 * g,
          pan,
        }),
        tone('sine', clampF(f * 2), hit(0.35), { start, gain: 0.15 * g, pan }),
        noise('white', 7, hit(0.012), { start, filter: hp(3000), gain: 0.05 * g, pan }),
      ];
    case 'bowed':
    case 'tremolo': {
      const env = L ? seam(xf) : sus(voice === 'bowed' ? 0.22 : 0.08, 0.35, 0.8);
      const trem = voice === 'tremolo' ? { rate: snap(7), depth: 0.75 } : undefined;
      return [
        tone('sawtooth', snap(f), env, {
          start,
          gate: o.dur,
          filter: lp(clampF(Math.min(1800, f * 3))),
          vibrato: { rate: 5.5, depth: 7 },
          gain: 0.22 * g,
          pan,
          ...(trem ? { tremolo: trem } : {}),
        }),
        tone('sawtooth', snap(f * 1.004), env, {
          start,
          gate: o.dur,
          filter: lp(clampF(Math.min(1500, f * 2.5))),
          gain: 0.12 * g,
          pan: -pan * 0.5,
          ...(trem ? { tremolo: trem } : {}),
        }),
      ];
    }
    case 'whistle': {
      const env = sus(0.05, 0.25, 0.8);
      return [
        tone('sine', f, env, {
          start,
          gate: o.dur,
          vibrato: { rate: 5.5, depth: 14 },
          gain: 0.45 * g,
          pan,
        }),
        tone('triangle', clampF(f * 2), env, { start, gate: o.dur, gain: 0.04 * g, pan }),
        noise('pink', 13, env, {
          start,
          gate: o.dur,
          filter: bp(clampF(f * 2), 2),
          gain: 0.06 * g,
          pan,
        }),
      ];
    }
    case 'harmonic': {
      const env: Envelope = {
        attack: o.dur * 0.4,
        decay: o.dur * 0.6,
        sustain: 0,
        release: 0.05,
        curve: 'linear',
      };
      return [
        tone('sine', f, env, { start, gain: 0.12 * g, tremolo: { rate: 0.4, depth: 0.4 }, pan }),
        tone('sine', clampF(f * 1.5), env, { start, gain: 0.05 * g, pan: -pan }),
      ];
    }
    case 'glass':
      return [
        bell(f, 2.2, { start, ratio: 2.76, index: 1.1, gain: 0.3 * g, pan }),
        tone('sine', clampF(f * 2), hit(0.7), { start, gain: 0.08 * g, pan }),
      ];
    case 'celesta':
      return [
        bell(f, 1.1, { start, ratio: 2, index: 0.8, gain: 0.25 * g, pan }),
        tone('sine', f, hit(1.4), { start, gain: 0.15 * g, pan }),
      ];
    case 'horn': {
      const env = sus(0.14, 0.5, 0.85, 0.3);
      return [
        tone('sawtooth', f, env, {
          start,
          gate: o.dur,
          filter: lp(clampF(f * 4), clampF(f * 1.8)),
          gain: 0.26 * g,
          pan,
        }),
        tone('sawtooth', f * 1.003, env, {
          start,
          gate: o.dur,
          filter: lp(clampF(f * 2.5)),
          gain: 0.16 * g,
          pan,
        }),
        tone('sine', f / 2, env, { start, gate: o.dur, gain: 0.12 * g, pan }),
      ];
    }
    case 'iron':
      return [
        bell(f, 1.3, { start, ratio: 1.41, index: 2.6, gain: 0.3 * g, pan }),
        noise('white', 17, hit(0.03), { start, filter: bp(2400, 2), gain: 0.12 * g, pan }),
        tone('sine', f / 2, hit(0.5), { start, gain: 0.2 * g, pan }),
      ];
    case 'swirl':
      return [
        tone('sawtooth', f, hit(Math.max(0.3, o.dur * 0.9), 0.01), {
          start,
          filter: lp(clampF(f * 7), clampF(f * 1.4), 5),
          gain: 0.2 * g,
          pan,
        }),
        tone('sawtooth', f * 1.007, hit(Math.max(0.3, o.dur * 0.9), 0.01), {
          start,
          filter: lp(clampF(f * 4), clampF(f * 1.2), 3),
          gain: 0.12 * g,
          pan: -pan,
        }),
      ];
    case 'sub': {
      const env = sus(0.015, 0.15, 0.9, 0.1);
      return [
        tone('sine', f, env, { start, gate: Math.max(0.1, o.dur * 0.85), gain: 0.42 * g }),
        tone('triangle', f, env, {
          start,
          gate: Math.max(0.1, o.dur * 0.85),
          gain: 0.12 * g,
          filter: lp(300),
        }),
      ];
    }
    case 'drum':
      return [
        tone('sine', 66, hit(0.45), { start, freqEnd: 40, glide: 0.15, gain: 0.6 * g, pan }),
        noise('brown', 221, hit(0.18), { start, filter: lp(150), gain: 0.3 * g, pan }),
      ];
    case 'tom':
      return [
        tone('sine', 125, hit(0.3), { start, freqEnd: 78, glide: 0.12, gain: 0.42 * g, pan }),
        noise('pink', 31, hit(0.07), { start, filter: bp(320, 1.5), gain: 0.18 * g, pan }),
      ];
    case 'tick':
      return [
        noise('white', 41, hit(0.025), { start, filter: bp(clampF(f), 8), gain: 0.35 * g, pan }),
        tone('sine', clampF(f), hit(0.02), { start, gain: 0.06 * g, pan }),
      ];
    case 'shaker':
      return [
        noise(
          'white',
          53,
          { attack: 0.01, decay: 0.08, sustain: 0, release: 0.01, curve: 'exp' },
          {
            start,
            filter: hp(5000),
            gain: 0.12 * g,
            pan,
          },
        ),
      ];
    case 'choir':
    case 'hum': {
      // Sung voices (formant synthesis): two singers a few cents apart on each note. The Choir
      // sings `ah` in its melody and swells; it hums `oo` under everything.
      const vowel: Vowel = voice === 'choir' ? 'a' : 'u';
      const env = L ? seam(xf) : sus(voice === 'choir' ? 0.16 : 0.5, 0.7, 0.85, 0.3);
      const level = voice === 'choir' ? 1.1 : 1.5;
      return [-6, 7].flatMap((cents, k) =>
        formant(snap(f * 2 ** (cents / 1200)), vowel, env, {
          start,
          gate: o.dur,
          vibrato: { rate: snap(4.8 + k * 0.6), depth: voice === 'choir' ? 13 : 8 },
          gain: level * g * (k ? 0.8 : 1),
          pan: pan + (k ? 0.25 : -0.25),
          top: TOP,
        }),
      );
    }
    case 'churn':
      // The Dredger's engine: a wet grinding pulse.
      return [
        tone('sawtooth', f, hit(Math.max(0.25, o.dur * 0.8), 0.01), {
          start,
          filter: lp(clampF(Math.min(420, f * 5)), clampF(f * 1.5), 2),
          tremolo: { rate: 13, depth: 0.55 },
          gain: 0.3 * g,
          pan,
        }),
        noise('brown', 71, hit(Math.max(0.2, o.dur * 0.7), 0.01), {
          start,
          filter: bp(230, 1.6),
          tremolo: { rate: 9, depth: 0.6 },
          gain: 0.35 * g,
          pan: -pan,
        }),
      ];
    case 'chain': {
      // The Anchor's chain: three iron links knocking, a little apart.
      const out: Layer[] = [];
      for (let k = 0; k < 3; k++) {
        const fk = clampF(f * (1 + [0, 0.29, -0.13][k]!));
        const p = pan + (k - 1) * 0.2;
        out.push(
          bell(fk, 0.12, {
            start: start + k * 0.055,
            ratio: 3.71,
            index: 2.2,
            gain: 0.2 * g,
            pan: p,
          }),
          noise('white', 81 + k, hit(0.01, 0.001), {
            start: start + k * 0.055,
            filter: bp(clampF(fk * 2), 2.5),
            gain: 0.1 * g,
            pan: p,
          }),
        );
      }
      return out;
    }
    case 'surf': {
      const env: Envelope = {
        attack: o.dur * 0.45,
        decay: o.dur * 0.55,
        sustain: 0,
        release: 0.05,
        curve: 'linear',
      };
      return [noise('pink', 61, env, { start, filter: lp(700, 250), gain: 0.22 * g, pan })];
    }
  }
}

/** Synth layers for a list of notes at `bps` seconds per beat. */
export function notesToLayers(notes: readonly NoteEv[], bps: number, loopLen?: number): Layer[] {
  const out: Layer[] = [];
  for (const n of notes) {
    const start = n.beat * bps;
    const dur = n.beats * bps;
    const whole = loopLen !== undefined && n.beat === 0 && Math.abs(dur - loopLen) < 1e-6;
    out.push(
      ...voiceLayers(n.voice, n.midi, {
        start,
        dur,
        gain: n.gain,
        pan: n.pan,
        ...(whole ? { loopLen } : {}),
      }),
    );
  }
  return out;
}

/** A spec long enough for every layer (no normalise: `levelTo` runs after the fold). */
function specFor(layers: Layer[], min: number, channels: 1 | 2): SoundSpec {
  let end = min;
  for (const l of layers) end = Math.max(end, layerEnd(l));
  return {
    duration: Math.ceil((end + 0.05) * 100) / 100,
    layers,
    channels,
    sampleRate: MUSIC_RATE,
  };
}

export type StemKey = 'bed' | Tier;

export interface StemDef {
  key: StemKey;
  spec: SoundSpec;
  /** Loop length in seconds (whole bars). */
  loop: number;
}

/** The looping stems of a theme: its bed (mono) and its tiers (stereo). */
export function themeStems(t: Theme): StemDef[] {
  const bps = beatSec(t);
  const loop = loopSec(t);
  const out: StemDef[] = [
    { key: 'bed', spec: specFor(notesToLayers(t.bed, bps, loop), loop, 1), loop },
  ];
  for (const tier of ['calm', 'act', 'dire'] as const) {
    const notes = t.tiers[tier];
    if (!notes) continue;
    out.push({ key: tier, spec: specFor(notesToLayers(notes, bps, loop), loop, 2), loop });
  }
  return out;
}

/** Melody notes shorter than this many beats use the short render; longer ones the long. */
export const LONG_NOTE_BEATS = 1.5;
/** Gate lengths of the two renders of a melody note, in beats. */
export const NOTE_GATES = { short: 0.85, long: 2.4 } as const;

/** Voices that hold while gated (the rest ring out by themselves, so one render serves both). */
export const HELD_VOICES: ReadonlySet<VoiceId> = new Set([
  'reed',
  'whistle',
  'horn',
  'bowed',
  'choir',
  'hum',
]);

/** One melody note of a theme (mono; the director pans it). */
export function noteSpec(t: Theme, midi: number, length: 'short' | 'long'): SoundSpec {
  const bps = beatSec(t);
  const layers = voiceLayers(t.melodyVoice, midi, {
    start: 0,
    dur: NOTE_GATES[length] * bps,
    gain: 1,
    pan: 0,
  });
  return specFor(layers, 0.1, 1);
}

/** A stinger as a one-shot (stereo). */
export function stingerSpec(name: StingerName): SoundSpec {
  const layers = notesToLayers(STINGER_NOTES[name], STINGER_BEAT);
  return specFor(layers, Math.min(1, STINGER_LENGTH[name]), 2);
}

// ---------------------------------------------------------------------------------- samples

/**
 * Fold everything past `loopLen` samples back onto the head (adding, as many times as it
 * takes), so the loop sounds as if it had always been playing.
 */
export function wrapTail(data: Float32Array, loopLen: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(loopLen);
  for (let i = 0; i < data.length; i++) out[i % loopLen]! += data[i]!;
  return out;
}

/** Scale channels so their joint peak is `level`; returns the gain applied (1 for silence). */
export function levelTo(channels: readonly Float32Array[], level: number): number {
  let peak = 0;
  for (const ch of channels)
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]!));
  if (peak < 1e-9) return 1;
  const g = level / peak;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i]! *= g;
  return g;
}
