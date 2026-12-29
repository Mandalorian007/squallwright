// @vitest-environment happy-dom
/**
 * cap38: Undo and Restart never stand as icons alone where a short word fits (↻ read as "redo"),
 * and the board's spawn labels never break a word ("AHOGADO / S" at 667x375, Spanish).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createCopy } from '../content/copy';
import textEs from '../content/data/text.es.json';
import text from '../content/data/text.json';
import { fitFloor } from '../render/overlays-dom';
import { drawnScale } from './breaks';

const src = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const en = createCopy(text);
const es = createCopy(textEs);

afterEach(() => {
  document.body.replaceChildren();
});

describe('cap38 #1: Undo and Restart wear a short word', () => {
  it('each has a short caption in both languages, short enough for a 44 px button', () => {
    for (const key of ['hud.controls.undoShort', 'hud.controls.restartShort'] as const) {
      expect(en.has(key), key).toBe(true);
      expect(es.has(key), key).toBe(true);
      // One word each: it sits on one line under the icon, never wrapped or cut.
      for (const c of [en, es]) expect(c.t(key)).toMatch(/^\S{2,7}$/u);
    }
    // Spanish says it in Spanish, and Restart's word is not a "redo".
    expect(es.t('hud.controls.undoShort')).not.toBe(en.t('hud.controls.undoShort'));
    expect(es.t('hud.controls.restartShort')).not.toBe(en.t('hud.controls.restartShort'));
    expect(es.t('hud.controls.restartShort')).not.toMatch(/rehacer/i);
  });

  it('the controls carry the caption, hidden from screen readers (the name says it)', () => {
    const c = src('./hud/controls.ts');
    expect(c).toMatch(/sw-ctl__cap'[^)]*aria-hidden[^)]*hud\.controls\.undoShort/);
    expect(c).toMatch(/sw-ctl__cap'[^)]*aria-hidden[^)]*hud\.controls\.restartShort/);
  });

  it('fitLabels tries full words, then icon over short word, then the icon alone', () => {
    const r = src('./hud/render.ts');
    const fit = r.slice(r.indexOf('function fitLabels'), r.indexOf('function fitMove'));
    expect(fit).toMatch(/hud\.portrait\(\)/);
    expect(fit.indexOf("'short'")).toBeGreaterThan(-1);
    expect(fit.indexOf("'short'")).toBeLessThan(fit.lastIndexOf("'icon'"));
    // The short caption is 12 px, one line, shown on its side in short mode and upright always.
    const css = src('./carnival.ts');
    expect(css).toMatch(/\[data-fit="short"\] \.sw-ctl__cap,/);
    expect(css).toMatch(
      /:not\(\[data-fit="icon"\]\) \.sw-ctl__cap \{[^}]*white-space: nowrap; font-size: 12px/,
    );
  });
});

describe('cap38 #2: spawn labels never break a word', () => {
  it('the floor label wraps only at spaces', () => {
    const css = src('../render/overlays-dom.ts');
    const rule = css.match(/\.sw-bdg--spawn span \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/overflow-wrap: normal/);
    expect(rule).not.toMatch(/anywhere|break-all/);
  });

  it('a line whose word is wider than the box is set smaller until it fits', () => {
    const el = document.createElement('div');
    el.hidden = true;
    const a = document.createElement('span');
    a.textContent = 'Ahogados';
    const b = document.createElement('span');
    b.textContent = 'aquí';
    el.append(a, b);
    document.body.append(el);
    // happy-dom lays nothing out: "Ahogados" is 104 px of a 100 px line at 17 px, "aquí" fits.
    a.style.fontSize = '30px'; // a stale size from an earlier content: cleared first
    const px = () => Number.parseFloat(a.style.fontSize) || 17;
    Object.defineProperty(a, 'clientWidth', { get: () => (el.hidden ? 0 : 100) });
    Object.defineProperty(a, 'scrollWidth', { get: () => (el.hidden ? 0 : (104 * px()) / 17) });
    Object.defineProperty(b, 'clientWidth', { get: () => 100 });
    Object.defineProperty(b, 'scrollWidth', { get: () => 40 });
    const real = window.getComputedStyle.bind(window);
    window.getComputedStyle = ((e: Element) =>
      e === a
        ? ({ fontSize: `${px()}px` } as CSSStyleDeclaration)
        : real(e)) as typeof getComputedStyle;
    try {
      fitFloor(el);
    } finally {
      window.getComputedStyle = real;
    }
    const aPx = px();
    expect(aPx).toBeLessThan(17);
    // Only as much smaller as the word needs: a few per cent, never a jump to tiny type.
    expect(aPx).toBeGreaterThanOrEqual(16);
    expect((104 * aPx) / 17).toBeLessThanOrEqual(100.5);
    expect(b.style.fontSize).toBe('');
    // A hidden label stays hidden.
    expect(el.hidden).toBe(true);
  });

  it('the word check covers the board badges, reading lines in screen px', () => {
    const b = src('./breaks.ts');
    expect(b).not.toMatch(/closest\('[^']*sw-bdg-layer/);
    expect(b).toMatch(/drawnScale\(el\)/);
    // An element drawn at a third of its layout size reads its lines a third as far apart.
    const el = document.createElement('div');
    document.body.append(el);
    Object.defineProperty(el, 'offsetHeight', { get: () => 100 });
    el.getBoundingClientRect = () => ({ height: 33 }) as DOMRect;
    expect(drawnScale(el)).toBeCloseTo(0.33);
    const plain = document.createElement('div');
    expect(drawnScale(plain)).toBe(1);
  });
});
