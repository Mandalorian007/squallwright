import { describe, expect, it } from 'vitest';
import { createCopy } from './copy';
import enText from './data/text.json' with { type: 'json' };
import { loadContent } from './index';
import { pickLocale, pseudo } from './locale';
import { loadStory } from './story';

describe('locale picking', () => {
  it('reads ?lang, then the saved choice, then the browser', () => {
    expect(pickLocale({ search: '?lang=es', saved: 'en', navigator: 'en-US' })).toBe('es');
    expect(pickLocale({ search: '?seed=3&lang=xx' })).toBe('xx');
    expect(pickLocale({ search: '?lang=fr', saved: 'es' })).toBe('es');
    expect(pickLocale({ navigator: 'es-MX' })).toBe('es');
    expect(pickLocale({ navigator: 'en-GB' })).toBe('en');
    expect(pickLocale({ navigator: 'pt-BR' })).toBe('en');
    expect(pickLocale({})).toBe('en');
  });
});

describe('the pseudo-locale', () => {
  it('accents words, pads 30% and keeps holes and plurals', () => {
    const s = pseudo('Hits for {n}.');
    expect(s).toMatch(/^Híts f[oó]r \{n\}·+\.$/);
    const p = pseudo('{n, plural, one {# turn} other {# turns}} left.');
    expect(createCopy({ k: p }).t('k' as never, { n: 2 })).toMatch(/^2 túrñs léft·+\.$/);
  });
});

describe('every locale loads', () => {
  for (const l of ['en', 'es', 'xx'] as const) {
    it(`${l}: the pack and the story validate`, () => {
      const pack = loadContent(l);
      expect(Object.keys(pack.units).length).toBeGreaterThan(3);
      expect(loadStory(l).scenes.prologue).toBeTruthy();
    });
  }
  it('the pseudo pack differs from English only in words', () => {
    const en = loadContent('en');
    const xx = loadContent('xx');
    expect(xx.abilities.bolt.damage).toBe(en.abilities.bolt.damage);
    expect(xx.abilities.bolt.name).not.toBe(en.abilities.bolt.name);
    expect(Object.keys(xx.maps)).toEqual(Object.keys(en.maps));
    expect(enText.settings.title).toBe('Settings');
  });
});
