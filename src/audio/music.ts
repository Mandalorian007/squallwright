/**
 * The battle bed: a low D drone (always), a muffled two-beat pulse (when the Drowned are acting
 * or the storm-glass runs low), and between them sparse shanty phrases on a far reed voice,
 * with frogs and a curlew in the gaps. The phrases are planned here (pure, seeded) and the
 * runtime schedules each one against the audio clock with `play`'s `delay`.
 */
import { type AudioEngine, rng, type Voice } from '@thunderclap-engine/engine/audio';
import { MELODY_NOTES } from './bank';

export const BPM = 72;
export const BEAT = 60 / BPM;

/** Shanty motifs as [index into MELODY_NOTES, beats]. Index 7 is D4, the home note. */
export const MOTIFS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [7, 1],
    [9, 0.5],
    [10, 0.5],
    [11, 1.5],
    [9, 0.5],
    [7, 2],
  ],
  [
    [11, 1],
    [10, 0.5],
    [9, 0.5],
    [7, 1],
    [6, 1],
    [7, 2],
  ],
  [
    [4, 1],
    [7, 1],
    [9, 1.5],
    [8, 0.5],
    [7, 2],
  ],
  [
    [9, 1],
    [11, 1],
    [12, 1],
    [11, 0.5],
    [9, 0.5],
    [7, 2],
  ],
  [
    [7, 0.5],
    [7, 0.5],
    [7, 0.5],
    [7, 0.5],
    [9, 1],
    [11, 1],
    [7, 2],
  ],
  [
    [14, 1.5],
    [12, 0.5],
    [11, 1],
    [9, 1],
    [10, 0.5],
    [9, 0.5],
    [7, 2],
  ],
];

export interface Note {
  sound: string;
  /** Seconds from the phrase start. */
  t: number;
  gain: number;
  pan: number;
}

/** One phrase: a motif, sometimes an octave down, at a soft level. */
export function planPhrase(rand: () => number, tension: number): Note[] {
  const motif = MOTIFS[Math.floor(rand() * MOTIFS.length)] ?? MOTIFS[0]!;
  const low = rand() < 0.35 + tension * 0.3;
  const pan = (rand() * 2 - 1) * 0.4;
  const out: Note[] = [];
  let t = 0;
  for (const [idx, beats] of motif) {
    const i = low && idx >= 7 ? idx - 7 : idx;
    const midi = MELODY_NOTES[Math.max(0, Math.min(MELODY_NOTES.length - 1, i))];
    out.push({ sound: `music.note.${midi}`, t, gain: 0.32 + rand() * 0.08, pan });
    t += beats * BEAT;
  }
  return out;
}

/** Seconds of rest before the next phrase: longer when calm, shorter under pressure. */
export function restAfterPhrase(rand: () => number, tension: number): number {
  const bars = 3 + Math.floor(rand() * 4) - Math.round(tension * 2);
  return Math.max(2, bars) * 4 * BEAT;
}

/** The runtime bed on the engine's `music` bus. */
export class MusicBed {
  private drone: Voice | null = null;
  private pulse: Voice | null = null;
  private tension = 0;
  private on = false;
  private toPhrase = 6;
  private toFen = 9;
  private readonly rand: () => number;

  constructor(
    private readonly audio: AudioEngine,
    seed = 7,
  ) {
    this.rand = rng(seed);
  }

  get playing(): boolean {
    return this.on;
  }

  start(): void {
    if (this.on) return;
    this.on = true;
    this.drone = this.audio.loop('music.drone', { bus: 'music', gain: 0.8, fadeIn: 4 });
    this.toPhrase = 5 + this.rand() * 4;
    if (this.tension > 0.5) this.startPulse();
  }

  stop(fade = 2): void {
    if (!this.on) return;
    this.on = false;
    this.drone?.stop(fade);
    this.drone = null;
    this.pulse?.stop(fade);
    this.pulse = null;
  }

  /** 0 calm, 1 the Drowned acting or the glass nearly empty. */
  setTension(t: number): void {
    const next = Math.max(0, Math.min(1, t));
    if (next === this.tension) return;
    this.tension = next;
    if (!this.on) return;
    if (next > 0.5) this.startPulse();
    else if (this.pulse) {
      this.pulse.stop(3);
      this.pulse = null;
    }
  }

  private startPulse(): void {
    if (this.pulse) return;
    this.pulse = this.audio.loop('music.pulse', { bus: 'music', gain: 0.55, fadeIn: 2.5 });
  }

  update(dt: number): void {
    if (!this.on || this.audio.state !== 'running') return;
    this.toPhrase -= dt;
    if (this.toPhrase <= 0) {
      const notes = planPhrase(this.rand, this.tension);
      for (const n of notes)
        this.audio.play(n.sound, { bus: 'music', delay: n.t, gain: n.gain, pan: n.pan });
      const len = notes.length ? notes[notes.length - 1]!.t + 2 * BEAT : 0;
      this.toPhrase = len + restAfterPhrase(this.rand, this.tension);
    }
    this.toFen -= dt;
    if (this.toFen <= 0) {
      const curlew = this.rand() < 0.3;
      this.audio.play(curlew ? 'music.curlew' : 'music.frog', {
        bus: 'music',
        gain: curlew ? 0.25 : 0.35 + this.rand() * 0.2,
        rate: 0.9 + this.rand() * 0.2,
        pan: (this.rand() * 2 - 1) * 0.8,
      });
      this.toFen = 7 + this.rand() * 14;
    }
  }
}
