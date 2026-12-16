import { validateSpec } from '@thunderclap-engine/engine/audio';
import { describe, expect, it } from 'vitest';
import {
  HELD_VOICES,
  LEVELS,
  levelTo,
  MUSIC_RATE,
  noteSpec,
  stingerSpec,
  themeStems,
  wrapTail,
} from './orchestra';
import { loopSec, melodyNotes, STINGER_LENGTH, STINGERS, THEME_IDS, THEMES } from './score';

describe('orchestra', () => {
  it('every theme stem is a valid spec longer than its loop', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      const stems = themeStems(t);
      expect(stems[0]!.key).toBe('bed');
      expect(stems.length).toBeGreaterThanOrEqual(2);
      expect(stems.length).toBeLessThanOrEqual(4);
      for (const s of stems) {
        expect(validateSpec(s.spec), `${id}/${s.key}`).toEqual([]);
        expect(s.loop).toBeCloseTo(loopSec(t), 9);
        expect(s.spec.duration).toBeGreaterThanOrEqual(s.loop);
        // The overhang folds back once at most, so a stem never costs much more than its loop.
        expect(s.spec.duration).toBeLessThan(s.loop * 2);
        expect(s.spec.sampleRate).toBe(MUSIC_RATE);
        expect(s.spec.channels).toBe(s.key === 'bed' ? 1 : 2);
      }
    }
  });

  it('every melody note renders from a valid spec, both lengths', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      for (const midi of melodyNotes(t)) {
        expect(validateSpec(noteSpec(t, midi, 'short')), `${id} ${midi}`).toEqual([]);
        if (HELD_VOICES.has(t.melodyVoice))
          expect(validateSpec(noteSpec(t, midi, 'long')), `${id} ${midi}`).toEqual([]);
      }
    }
  });

  it('every stinger is a valid spec about as long as its stated length', () => {
    for (const s of STINGERS) {
      const spec = stingerSpec(s);
      expect(validateSpec(spec), s).toEqual([]);
      expect(spec.duration, s).toBeLessThanOrEqual(STINGER_LENGTH[s] + 0.1);
      expect(spec.duration, s).toBeGreaterThanOrEqual(STINGER_LENGTH[s] - 0.3);
    }
  });

  it('wrapTail folds the overhang onto the head, adding', () => {
    const data = new Float32Array([1, 2, 3, 4, 5, 6, 7]);
    expect([...wrapTail(data, 3)]).toEqual([1 + 4 + 7, 2 + 5, 3 + 6]);
    expect([...wrapTail(new Float32Array([1, 2]), 4)]).toEqual([1, 2, 0, 0]);
  });

  it('levelTo scales the joint peak and leaves silence alone', () => {
    const a = new Float32Array([0.1, -0.5]);
    const b = new Float32Array([0.25, 0]);
    levelTo([a, b], LEVELS.tier);
    expect(Math.max(...[...a, ...b].map(Math.abs))).toBeCloseTo(LEVELS.tier, 6);
    const z = new Float32Array(4);
    expect(levelTo([z], 0.5)).toBe(1);
  });
});
