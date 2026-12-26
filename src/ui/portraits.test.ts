// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadStory, MOODS, SPEAKERS } from '../content/story';
import { wrightFace } from './glyphs';
import { PORTRAIT_IDS, portrait, SPEAKER_COLOR, SPEAKER_NAME } from './portraits';

describe('portraits (portraits16)', () => {
  it('every speaker has its own portrait, name entry and colour', () => {
    expect([...PORTRAIT_IDS].sort()).toEqual([...SPEAKERS].sort());
    const art = new Set<string>();
    for (const id of SPEAKERS) {
      const svg = portrait(id);
      expect(svg.dataset.face).toBe(id);
      expect(svg.querySelectorAll('path, ellipse, circle').length).toBeGreaterThan(6);
      expect(SPEAKER_COLOR[id]).toMatch(/^#[0-9a-f]{6}$/);
      expect(id in SPEAKER_NAME).toBe(true);
      // No two speakers share a drawing (no generic face). Clip ids differ per instance.
      art.add(svg.innerHTML.replace(/sw-face-clip-\d+/g, ''));
    }
    expect(art.size).toBe(SPEAKERS.length);
  });

  it('every speaker in the scripts has a portrait', () => {
    for (const [id, sc] of Object.entries(loadStory().scenes))
      for (const l of sc.lines) {
        expect(PORTRAIT_IDS, `${id}: ${l.who}`).toContain(l.who);
        expect(() => portrait(l.who, { mood: l.mood })).not.toThrow();
      }
  });

  it('moods change the face; the small variant drops detail', () => {
    for (const id of ['wren', 'osric', 'hesper'] as const) {
      const looks = new Set(
        MOODS.map((mood) => portrait(id, { mood }).innerHTML.replace(/sw-face-clip-\d+/g, '')),
      );
      expect(looks.size).toBe(MOODS.length);
      const full = portrait(id).querySelectorAll('*').length;
      const small = portrait(id, { small: true }).querySelectorAll('*').length;
      expect(small).toBeLessThan(full);
    }
  });

  it('each portrait clips to its own disc (ids never collide)', () => {
    const a = portrait('wren').querySelector('clipPath')!.id;
    const b = portrait('wren').querySelector('clipPath')!.id;
    expect(a).not.toBe(b);
  });

  it('wrightFace is the small portrait unless asked', () => {
    expect(wrightFace('osric').dataset.small).toBe('');
    expect(wrightFace('osric', { small: false }).dataset.small).toBeUndefined();
  });
});
