import { rng } from '@thunderclap-engine/engine/audio';
import { describe, expect, it } from 'vitest';
import { BANK } from './bank';
import { BEAT, MOTIFS, planPhrase, restAfterPhrase } from './music';

describe('music bed', () => {
  it('every phrase note is a defined sound, in time order', () => {
    const r = rng(3);
    for (let i = 0; i < 200; i++) {
      const notes = planPhrase(r, i % 2);
      expect(notes.length).toBeGreaterThan(0);
      for (let j = 0; j < notes.length; j++) {
        expect(BANK[notes[j]!.sound], notes[j]!.sound).toBeDefined();
        if (j) expect(notes[j]!.t).toBeGreaterThan(notes[j - 1]!.t);
      }
    }
  });

  it('motifs resolve home to D', () => {
    for (const m of MOTIFS) expect(m[m.length - 1]![0]).toBe(7);
  });

  it('is sparse: rests are at least two bars, longer when calm', () => {
    const r = rng(9);
    let calm = 0;
    let tense = 0;
    for (let i = 0; i < 200; i++) {
      const c = restAfterPhrase(r, 0);
      const t = restAfterPhrase(r, 1);
      expect(t).toBeGreaterThanOrEqual(8 * BEAT);
      calm += c;
      tense += t;
    }
    expect(calm).toBeGreaterThan(tense);
  });
});
