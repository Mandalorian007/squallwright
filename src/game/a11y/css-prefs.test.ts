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
