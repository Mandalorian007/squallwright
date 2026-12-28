// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { installCssPrefs, motionMedia, setCssMotion, setTextScale } from './css-prefs';

describe('css prefs (settings20)', () => {
  it('points a reduced-motion query at the choice and leaves the rest of the query alone', () => {
    const q = '(prefers-reduced-motion: reduce)';
    expect(motionMedia(q, 'auto')).toBe(q);
    expect(motionMedia(q, 'reduce')).toBe('(min-width: 0px)');
    expect(motionMedia(q, 'full')).toBe('(max-width: 0px)');
    expect(motionMedia(`${q} and (orientation: portrait)`, 'full')).toBe(
      '(max-width: 0px) and (orientation: portrait)',
    );
  });

  it('scales the px font sizes of sheets already on the page and of sheets added later', async () => {
    const a = document.createElement('style');
    a.textContent = '.a { font-size: 14px; }';
    document.head.append(a);
    installCssPrefs(document);
    expect(a.textContent).toContain('var(--tc-text-scale, 1)');
    const b = document.createElement('style');
    b.textContent = '.b { font-size: 12px; color: red; }';
    document.head.append(b);
    await new Promise((r) => setTimeout(r, 0));
    expect(b.textContent).toContain('calc(12px * var(--tc-text-scale, 1))');
    // Scaled once: a second pass changes nothing.
    const once = b.textContent;
    installCssPrefs(document);
    expect(b.textContent).toBe(once);
  });

  it('sets the scale and motion marks on the root', () => {
    setTextScale(document, 1.2);
    expect(document.documentElement.style.getPropertyValue('--tc-text-scale')).toBe('1.2');
    setCssMotion(document, 'reduce');
    expect(document.documentElement.dataset.swMotion).toBe('reduce');
    setTextScale(document, 1);
    setCssMotion(document, 'auto');
  });
});

describe('large-text exceptions', () => {
  it('keeps the dock ability line at its own size, unscaled', () => {
    installCssPrefs(document);
    const el = document.getElementById('sw-text-prefs-style');
    expect(el?.textContent).toContain('font-size: calc(11.5px)');
    expect(el?.textContent).not.toContain('--tc-text-scale');
  });
});

describe('scaleCss', () => {
  it('scales by the text-scale variable with no floor, so normal size is exactly as drawn', async () => {
    const { scaleCss } = await import('./css-prefs');
    const out = scaleCss('.a { font-size: 11px; } .b { font: 800 10px/14px x; }');
    expect(out).toContain('calc(11px * var(--tc-text-scale, 1))');
    expect(out).toContain('calc(10px * var(--tc-text-scale, 1))');
    expect(out).not.toContain('--tc-text-min');
  });
});

describe('fix26b: a capped text floor', () => {
  it('floors every scaled size at --sw-text-floor (0 unless set), so Normal is unchanged', async () => {
    const { scaleCss, TEXT_FLOOR_VAR } = await import('./css-prefs');
    expect(TEXT_FLOOR_VAR).toBe('--sw-text-floor');
    const out = scaleCss('.a { font-size: 11px; }');
    expect(out).toContain('var(--sw-text-floor, 0px)');
  });
});

describe('fix26b: fluid sizes follow the text size too', () => {
  it('scales a body-size clamp() by the text scale and leaves display clamps alone', async () => {
    const { scaleCss } = await import('./css-prefs');
    const out = scaleCss(
      '.a { font-size: clamp(13px, 2.8vmin, 18px); } .t { font-size: clamp(40px, 8vmin, 72px); }',
    );
    expect(out).toContain('font-size: calc(clamp(13px, 2.8vmin, 18px) * var(--tc-text-scale, 1))');
    expect(out).toContain('font-size: clamp(40px, 8vmin, 72px)');
  });
});
