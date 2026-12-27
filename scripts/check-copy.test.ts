import { describe, expect, it } from 'vitest';
import { ALLOW, isSentence, scan, scanSource } from './check-copy.mjs';

const texts = (src: string) => scanSource(src).map((h: { text: string }) => h.text);

describe('check-copy', () => {
  it('flags sentence and label literals, templates included', () => {
    expect(texts(`el.textContent = 'Your heroes rest.';`)).toEqual(['Your heroes rest.']);
    expect(texts(`const b = button('End turn');`)).toEqual(['End turn']);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template
    expect(texts('const s = `${n} Drowned go down`;')).toEqual(['{…} Drowned go down']);
  });

  it('flags one-word labels in player sinks and words beside a hole (i18n2)', () => {
    expect(texts(`el.setAttribute('aria-label', 'Reload');`)).toEqual(['Reload']);
    expect(texts(`attr(el, 'title', 'Health');`)).toEqual(['Health']);
    expect(texts(`chips.push({ text: 'Win', tone: 'good' });`)).toEqual(['Win']);
    expect(texts(`el.textContent = done ? 'Shields' : '';`)).toEqual(['Shields']);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template
    expect(texts('const s = `${got} of 3 stars`;')).toEqual(['{…} of 3 stars']);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template
    expect(texts('const s = `${name} safe`;')).toEqual(['{…} safe']);
  });

  it('leaves one-word code out of sinks, and holes beside code', () => {
    expect(texts(`const mode = 'Reload';`)).toEqual([]);
    expect(texts(`el.dataset.kind = 'Tap';`)).toEqual([]);
    expect(texts(`el.setAttribute('role', 'Button');`)).toEqual([]);
    for (const s of [
      `weather:${'\u0000'}`,
      `url(#${'\u0000'})`,
      `${'\u0000'}-sky`,
      `0 2px ${'\u0000'} rgba(0,0,0,.4)`,
      `${'\u0000'} ${'\u0000'}`,
    ])
      expect(isSentence(s)).toBe(false);
  });

  it('lets code-shaped strings through', () => {
    for (const s of [
      'flex-start center',
      'solid 1px #fff',
      '600 14px "Instrument Sans", sans-serif',
      'translate(-50%, 0)',
      ':root, #app',
      'https://example.com/a b',
      'data-coach',
      'aria-label',
    ])
      expect(isSentence(s)).toBe(false);
  });

  it('skips imports, keys, comparisons, errors, logs and copy-ok lines', () => {
    expect(
      texts(
        [
          `import x from './Some Path';`,
          `const o = { 'Big Key Name': 1 };`,
          `if (s === 'Some Words Here') f();`,
          `throw new Error('Bad thing happened here');`,
          `console.warn('Heads up, this is dev only');`,
          `// copy-ok: a font family`,
          `const f = 'Fancy Display Face';`,
          `type T = 'Words In A Type';`,
        ].join('\n'),
      ),
    ).toEqual([]);
  });

  it('passes on the game today, with a short allowlist', () => {
    expect(scan()).toEqual([]);
    expect(Object.keys(ALLOW).length).toBeLessThanOrEqual(7);
  });
});
