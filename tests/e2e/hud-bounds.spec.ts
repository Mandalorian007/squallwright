/**
 * Every HUD control stays on screen (hud3, critic P1-6), at the checked viewports: with each
 * wright selected and each of its abilities armed, every visible HUD button lies inside the
 * viewport and is at least 44 px. Also: the weather card's label, where it shows, clears the
 * card's top edge (a11y R5), the town's marks are flat bone, never threat red (hearts18), an action readout leads with the action and reads the
 * end-turn change (critic P1-2), and a long help line wraps inside its band.
 *
 * Runs in the dev scene `?scene=hud` (the real HUD over the real rules). Screenshots
 * (git-ignored) go to docs/design/screens/local/hud3/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, frames, heroName, shot } from './helpers';

type Win = {
  __swHud: {
    fire(name: string): void;
    setHelp(text: string | null): void;
    inspect(x: number, y: number): void;
    inspectUnit(id: string): void;
  };
};

const VIEWPORTS = [
  [844, 390],
  [667, 375],
  [390, 844],
  [360, 780],
  [430, 932],
  [1280, 720],
] as const;

type Rect = { l: number; t: number; r: number; b: number } | null;

/** The on-screen rect of the first visible match, or null. */
function rectOf(page: Page, sel: string): Promise<Rect> {
  return page.evaluate((s) => {
    const el = [...document.querySelectorAll<HTMLElement>(s)].find(
      (e) => !e.closest('[hidden]') && e.getClientRects().length > 0,
    );
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  }, sel);
}

const overlaps = (a: Rect, b: Rect): boolean =>
  !!a && !!b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;

/** No text in these is cut off: each fits its own box (hud4, critic P2-6). */
function clipped(page: Page, sel: string): Promise<string[]> {
  return page.evaluate(
    (s) =>
      [...document.querySelectorAll<HTMLElement>(s)]
        .filter((e) => !e.closest('[hidden]') && e.getClientRects().length > 0)
        // Display type sits on a line-height under 1, so its own glyphs overhang a px or two.
        .filter((e) => e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 1)
        .map((e) => `${e.className}: ${e.textContent}`),
    sel,
  );
}

const HELP =
  'Orange shows where each Drowned will strike after your move. Every hit is shown first.';

interface Box {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Every visible button (and role=button) in the HUD and its floats. */
function hudButtons(page: Page): Promise<Box[]> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.sw-hud button, button.sw-hud, .sw-hud[role="button"]',
      ),
    ]
      .filter((b) => !b.closest('[hidden]') && b.offsetParent !== null)
      .map((b) => {
        const r = b.getBoundingClientRect();
        const name = (b.getAttribute('aria-label') || b.textContent || b.className).trim();
        return { name: name.slice(0, 30), x: r.x, y: r.y, w: r.width, h: r.height };
      }),
  );
}

async function inBounds(page: Page, width: number, height: number, what: string): Promise<void> {
  const boxes = await hudButtons(page);
  expect(boxes.length, what).toBeGreaterThan(4);
  for (const b of boxes) {
    const at = `${what}: ${b.name} at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;
    expect(b.x, at).toBeGreaterThanOrEqual(-0.5);
    expect(b.y, at).toBeGreaterThanOrEqual(-0.5);
    expect(b.x + b.w, at).toBeLessThanOrEqual(width + 0.5);
    expect(b.y + b.h, at).toBeLessThanOrEqual(height + 0.5);
    expect(Math.min(b.w, b.h), at).toBeGreaterThanOrEqual(43.5);
  }
  // fit34: and none lies under another control (what a tap on its middle and corners lands on).
  const covered = await page.evaluate(() =>
    (window as unknown as { __swOverflows(): unknown[] })
      .__swOverflows()
      .map(String)
      .filter((l) => l.includes('covered by')),
  );
  expect(covered, what).toEqual([]);
}

for (const [width, height] of VIEWPORTS) {
  const touch = width < 1000;
  test.describe(`HUD at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });

    test('every HUD button is on screen with any wright and ability armed', async ({ page }) => {
      await boot(page, `${DEV_URL}?scene=hud`);
      await page.waitForFunction(() => (window as unknown as Win).__swHud != null);
      await frames(page);
      await inBounds(page, width, height, 'nothing selected');

      for (const id of ['wren', 'osric', 'hesper'] as const) {
        const name = heroName(id);
        await page.locator('.sw-wcard', { hasText: new RegExp(name, 'i') }).click();
        await inBounds(page, width, height, `${name} selected`);
        // Landscape lists the abilities; the portrait dock's ability card is the button (hud13).
        const abilities = page.locator(
          '.sw-abtn:visible, .tc-region[data-region="cardLane"] > .sw-kit:visible',
        );
        const n = await abilities.count();
        expect(n, name).toBeGreaterThan(0);
        for (let i = 0; i < n; i++) {
          await abilities.nth(i).click();
          await frames(page);
          await inBounds(page, width, height, `${name} ability ${i + 1} armed`);
        }
        if (id === 'osric') await shot(page, `hud3/e2e-${width}x${height}-osric-armed`);
        await page.locator('.sw-abil__cancel').click();
      }

      // a11y R5: the weather card's label sits clear of its card's top edge. The portrait chip
      // and the short landscape card (height <= 420) show no label (D-032).
      const gap = await page.evaluate(() => {
        const card = document.querySelector('.sw-alm')?.getBoundingClientRect();
        const el = document.querySelector<HTMLElement>('.sw-alm > .sw-label');
        if (!el || el.getClientRects().length === 0) return null;
        const label = el.getBoundingClientRect();
        return card ? label.top - card.top : -1;
      });
      if (gap !== null) expect(gap).toBeGreaterThanOrEqual(4);

      // hearts18: the town's marks are flat bone, not threat red (red is danger, hearts are heroes').
      const mark = await page.evaluate(() => {
        const m = document.querySelector('.sw-glass__mark[data-on]');
        const s = m ? getComputedStyle(m) : null;
        return s ? { bg: s.backgroundColor, shadow: s.boxShadow } : null;
      });
      expect(mark?.bg).toBe('rgb(243, 236, 220)'); // the town bone (HUD.town)
      expect(mark?.shadow).toBe('none');
    });

    test('the forecast keeps clear of Undo and Restart, and an inspect card of the weather card', async ({
      page,
    }) => {
      await boot(page, `${DEV_URL}?scene=hud`);
      await page.waitForFunction(() => (window as unknown as Win).__swHud != null);
      await frames(page);
      for (const id of ['osric', 'wren', 'hesper'] as const) {
        const name = heroName(id);
        await page.locator('.sw-wcard', { hasText: new RegExp(name, 'i') }).click();
        await frames(page);
        const fc = await rectOf(page, '.sw-end__fc');
        for (const ctl of ['.sw-ctl button:first-child', '.sw-ctl button:last-child']) {
          const c = await rectOf(page, ctl);
          expect(c, ctl).not.toBeNull();
          expect(overlaps(fc, c), `forecast over ${ctl} with ${name}`).toBe(false);
        }
        if (id === 'osric') await shot(page, `hud4/e2e-${width}x${height}-forecast`);
        // Nothing cut short: the forecast, the ability words, the weather card's lines.
        expect(
          await clipped(page, '.sw-end__fc, .sw-abtn__text, .sw-alm__short, .sw-alm__name'),
          name,
        ).toEqual([]);
      }

      // A tile or a unit inspected: the weather card and the hearts stay in sight.
      for (const open of [
        () => page.evaluate(() => (window as unknown as Win).__swHud.inspect(3, 3)),
        () => page.evaluate(() => (window as unknown as Win).__swHud.inspectUnit('wren')),
      ]) {
        await open();
        await frames(page);
        const card = await rectOf(page, '.sw-insp');
        expect(card).not.toBeNull();
        for (const part of ['.sw-alm', '.sw-glass']) {
          const r = await rectOf(page, part);
          expect(r, part).not.toBeNull();
          expect(overlaps(card, r), `inspect card over ${part}`).toBe(false);
        }
        expect(
          await page.evaluate(
            () => getComputedStyle(document.querySelector('.sw-insp')!).pointerEvents,
          ),
        ).toBe('none');
      }
      await shot(page, `hud4/e2e-${width}x${height}-inspect`);
    });

    test('the action readout and a long help line fit their band', async ({ page }) => {
      await boot(page, `${DEV_URL}?scene=hud&situation=3`);
      await page.waitForFunction(() => (window as unknown as Win).__swHud != null);
      await page.evaluate(() => (window as unknown as Win).__swHud.fire('preview'));
      const read = page.locator('.sw-read');
      await expect(read).toHaveText(new RegExp(`^${copyPattern('readout.afterLead').source}`));
      // Situation 3: the bolt kills 2, and the forecast's 2 house hits drop to 0.
      await expect(read).toContainText(copy('readout.delta', { b: 2, a: 0 }));
      await expect(read).not.toContainText(copy('readout.housesSafe'));
      const fits = () =>
        page.evaluate(() => {
          const r = document.querySelector('.sw-read') as HTMLElement;
          const line = document.querySelector('.sw-read__line') as HTMLElement;
          const box = r.getBoundingClientRect();
          const l = line.getBoundingClientRect();
          return {
            clipped: line.scrollHeight > line.clientHeight + 1,
            inside: l.top >= box.top - 0.5 && l.bottom <= box.bottom + 0.5,
            onScreen: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
          };
        });
      expect(await fits()).toEqual({ clipped: false, inside: true, onScreen: true });
      await shot(page, `hud3/e2e-${width}x${height}-action`);

      await page.locator('.sw-abil__cancel').click();
      await page.evaluate((t) => (window as unknown as Win).__swHud.setHelp(t), HELP);
      await expect(page.locator('.sw-read[data-help]')).toContainText(HELP);
      expect(await fits()).toEqual({ clipped: false, inside: true, onScreen: true });
      await shot(page, `hud3/e2e-${width}x${height}-help`);
    });
  });
}
