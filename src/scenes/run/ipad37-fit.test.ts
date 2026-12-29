// @vitest-environment happy-dom
// ipad37: on a tablet (iPad landscape, 1180x700 in Safari) the reward card pushed Continue off
// screen. The fit is CSS: these check the rules that carry it stay scoped to tablets, so a phone's
// layout (fix26b, polish32, fit34) is untouched.
import { describe, expect, it } from 'vitest';
import { CARNIVAL_CSS } from '../../ui/carnival';
import { ensureRunStyles } from './styles';

const TABLET =
  '@media (orientation: landscape) and (min-height: 461px), (orientation: portrait) and (min-width: 700px) and (min-height: 701px)';
const TABLET_TYPE =
  '@media (orientation: landscape) and (min-height: 461px) and (max-height: 1000px)';
const UPRIGHT = '@media (orientation: portrait) and (min-width: 700px) and (min-height: 701px)';

function runCss(): string {
  ensureRunStyles(document);
  return document.getElementById('sw-run-style')?.textContent ?? '';
}

/** The body of the first `@media` block that opens with `head`. */
function block(css: string, head: string): string {
  const at = css.indexOf(`${head} {`);
  expect(at, head).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  throw new Error(`unclosed ${head}`);
}

/** Whether a media head of `(feature: value)` groups, joined by "and" and ",", holds at w x h
 *  (happy-dom's matchMedia does not read these). */
function matches(head: string, w: number, h: number): boolean {
  return head
    .replace(/^@media /, '')
    .split(',')
    .some((group) =>
      [...group.matchAll(/\(([a-z-]+): ([a-z0-9]+)\)/g)].every(([, f, v]) => {
        const n = Number.parseFloat(v!);
        if (f === 'orientation') return (w >= h ? 'landscape' : 'portrait') === v;
        if (f === 'min-height') return h >= n;
        if (f === 'max-height') return h <= n;
        if (f === 'min-width') return w >= n;
        if (f === 'max-width') return w <= n;
        throw new Error(`unknown feature ${f}`);
      }),
    );
}

describe('ipad37: the reward card on a tablet', () => {
  it('gives the card a row no taller than the room left, with the buttons in the next row', () => {
    const b = block(runCss(), TABLET);
    expect(b).toContain(
      'grid-template-rows: auto minmax(0, 1fr) minmax(0, max-content) auto minmax(0, 0.6fr)',
    );
    expect(b).toMatch(/> \.sw-run__center \{ grid-row: 3; min-height: 0; overflow-y: auto;/);
    expect(b).toMatch(/> \.sw-run__foot \{ grid-row: 4; \}/);
    // Only the reward and run-end screens.
    for (const sel of b.match(/\.sw-run\[data-screen='[a-z]+'\]/g) ?? []) {
      expect(["[data-screen='reward']", "[data-screen='won']", "[data-screen='lost']"]).toContain(
        sel.slice(7),
      );
    }
  });

  it('sizes the headline and stars by the screen height (dvh, so Safari bars count), within the old bounds', () => {
    const b = block(runCss(), TABLET_TYPE);
    expect(b).toContain('.sw-run__win .sw-run__h { font-size: clamp(28px, 5.8dvh, 52px); }');
    expect(b).toContain(
      '.sw-run__win .sw-stars--big .sw-star { font-size: clamp(44px, 8.6dvh, 76px); }',
    );
    expect(b).toMatch(/:root\[data-sw-text\] \.sw-run__tail \{ flex-flow: row wrap;/);
  });

  it('gives an upright tablet a wider card than a phone', () => {
    expect(block(runCss(), UPRIGHT)).toContain('.sw-run__win { width: min(100%, 600px); }');
  });

  it('leaves a phone alone: none of the three blocks matches a phone, each matches a tablet', () => {
    const css = runCss();
    for (const head of [TABLET, TABLET_TYPE, UPRIGHT]) block(css, head);
    const phones = [
      [844, 390],
      [667, 375],
      [932, 430],
      [390, 844],
      [360, 640],
      [430, 932],
    ];
    for (const [w, h] of phones) {
      for (const head of [TABLET, TABLET_TYPE, UPRIGHT])
        expect(matches(head, w, h), `${head} at ${w}x${h}`).toBe(false);
    }
    expect(matches(TABLET, 1180, 700) && matches(TABLET_TYPE, 1180, 700)).toBe(true);
    expect(matches(TABLET, 1024, 680) && matches(TABLET_TYPE, 1024, 680)).toBe(true);
    expect(matches(TABLET, 820, 1100) && matches(UPRIGHT, 820, 1100)).toBe(true);
    // A tall desktop keeps the card's own clamp sizes.
    expect(matches(TABLET_TYPE, 1440, 1100)).toBe(false);
  });
});

describe('ipad37: the battle rail on a tablet', () => {
  it('lets the turn words wrap, and keeps Undo and Restart at Normal size at Larger text', () => {
    const big = '.tc-overlay:not([data-form-factor^="phone"])';
    expect(CARNIVAL_CSS).toContain(`${big} .sw-turn__text { white-space: normal; min-width: 0; }`);
    expect(CARNIVAL_CSS).toContain(
      `:root[data-sw-text] ${big} .sw-ctl .sw-hb:not(.sw-ctl__hint) { --tc-text-scale: 1;`,
    );
  });
});
