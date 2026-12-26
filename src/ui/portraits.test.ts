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

  it("story17: the bust is unclipped, shaded and rim-lit, with the hero's tool beside them", () => {
    for (const id of PORTRAIT_IDS) {
      const b = portrait(id, { bust: true });
      expect(b.dataset.bust).toBe('');
      expect(b.querySelector('clipPath')).toBeNull();
      expect(b.querySelector('radialGradient')).not.toBeNull();
      expect(b.querySelector('g')!.getAttribute('filter')).toMatch(/^url\(#sw-bust-rim-\d+\)$/);
    }
    for (const id of ['wren', 'osric', 'hesper'] as const) {
      const bust = portrait(id, { bust: true }).querySelectorAll('g *').length;
      const badge = portrait(id).querySelectorAll('g *').length;
      expect(bust).toBeGreaterThan(badge - 2); // no badge disc, but a tool added
    }
  });

  it("story17: the heroes wear their 3D models' colours", () => {
    const fills = (id: 'wren' | 'osric' | 'hesper') => portrait(id).innerHTML;
    expect(fills('wren')).toContain('#f2b81f'); // mustard oilskin
    expect(fills('osric')).toContain('#2fb88a'); // mint shirt
    expect(fills('osric')).toContain('#cfeee2'); // pale scarf
    expect(fills('hesper')).toContain('#3f9de6'); // slate-blue hood
    expect(fills('hesper')).toContain('#f0e8d4'); // fur collar
  });
});
