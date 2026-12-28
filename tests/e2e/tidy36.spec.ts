/**
 * tidy36: the title of a returning player with a run saved and a daily streak (today's squall
 * played, so the Daily reads "✓ Repetir…"), at Larger text on a landscape phone. At 667x375 in
 * Spanish Continue and the New run / ✓ Repetir row ran past the screen and over each other
 * (`__swOverflows`: `.sw-title__actions`, `.sw-title__pair`, the daily button). Every control now
 * fits, on screen, with none over another, at 667x375 and 844x390, in Spanish and English.
 */
import type { Page } from '@playwright/test';
import type { GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames } from './helpers';

interface Win {
  __sw: { keep(state: GameState): void; toTitle(): Promise<void> };
  __swRun: { jump(name: string): void; state(): GameState };
  __swOverflows(): unknown[];
}
type Rect = [left: number, top: number, right: number, bottom: number];

const SHOTS = process.env.TIDY36_SHOTS;

/** Past the tutorial, two battles won, Larger text, a 3-day streak through today, a run kept. */
async function returning(page: Page, lang: string): Promise<void> {
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
  const url = `${DEV_URL}?scene=run&seed=1&lang=${lang}`;
  await boot(page, url);
  const dates = ['2026-12-25', '2026-12-26', '2026-12-27'];
  await page.evaluate((dates) => {
    localStorage.clear();
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    const day = (date: string) => ({
      attempts: 1,
      firstWon: true,
      best: {
        date,
        mapId: 'the-spit',
        won: true,
        reason: 'survived',
        turns: 5,
        turnLimit: 5,
        glass: 6,
        glassMax: 7,
        houses: 8,
        housesSaved: 8,
        kills: 5,
        wrightsDown: 0,
        turnLoss: [0, 0, 0, 0, 0],
      },
    });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      JSON.stringify({ v: 1, t: 1, d: { motion: 'auto', text: 'larger', haptics: true } }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:battles',
      env({ version: 1, best: { weir: 2, millrace: 3 }, met: { weir: ['houses'] } }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:daily',
      env({ version: 1, days: Object.fromEntries(dates.map((d) => [d, day(d)])) }),
    );
  }, dates);
  await boot(page, url);
  await page.waitForFunction(() => (window as unknown as Win).__swRun != null);
  await page.evaluate(async () => {
    const w = window as unknown as Win;
    w.__swRun.jump('chooseRegion');
    w.__sw.keep(w.__swRun.state());
    await w.__sw.toTitle();
  });
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('title-streak')).toBeVisible();
  await expect(page.locator('.sw-title__pair [data-testid="daily"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.swText)).toBe('130');
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await frames(page);
}

function rects(page: Page, sel: string): Promise<[string, Rect][]> {
  return page.evaluate(
    (s) =>
      [...document.querySelectorAll<HTMLElement>(s)]
        .filter((e) => e.getClientRects().length > 0)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return [e.dataset.testid ?? e.className, [r.left, r.top, r.right, r.bottom]] as [
            string,
            Rect,
          ];
        }),
    sel,
  );
}
const apart = (a: Rect, b: Rect): boolean =>
  a[2] <= b[0] + 0.5 || b[2] <= a[0] + 0.5 || a[3] <= b[1] + 0.5 || b[3] <= a[1] + 0.5;

for (const [width, height] of [
  [667, 375],
  [844, 390],
] as const) {
  for (const lang of ['es', 'en'] as const) {
    test.describe(`title at ${width}x${height}, Larger text, ${lang}, a streak and a run`, () => {
      test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });

      test('Continue, New run and ✓ Replay fit, with nothing over anything', async ({ page }) => {
        await returning(page, lang);
        if (SHOTS)
          await page.screenshot({ path: `${SHOTS}/title-streak-${lang}-${width}x${height}.png` });
        const daily = page.getByTestId('daily');
        expect(await daily.textContent()).toContain('✓');
        expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);

        // Every control on the title (the column, the corner, the streak badge, the name) is on
        // screen, and no two lie over each other.
        const all = await rects(
          page,
          [
            '.sw-title__actions > .sw-btn',
            '.sw-title__pair > .sw-btn',
            '.sw-title__actions > .sw-title__discord:not([hidden])',
            '.sw-title__corner > *',
            '.sw-title__streak',
            '.sw-title__name',
            '.sw-title__tag',
          ].join(', '),
        );
        expect(all.length).toBeGreaterThanOrEqual(6);
        for (const [what, r] of all) {
          expect(r[0], `${what} left`).toBeGreaterThanOrEqual(-0.5);
          expect(r[1], `${what} top`).toBeGreaterThanOrEqual(-0.5);
          expect(r[2], `${what} right`).toBeLessThanOrEqual(width + 0.5);
          expect(r[3], `${what} bottom`).toBeLessThanOrEqual(height + 0.5);
        }
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) {
            const [a, ra] = all[i]!;
            const [b, rb] = all[j]!;
            // The badge sits on the Daily button's corner by design.
            if (/streak/.test(a + b) && /daily/.test(a + b)) continue;
            expect(apart(ra, rb), `${a} ${ra.map(Math.round)} vs ${b} ${rb.map(Math.round)}`).toBe(
              true,
            );
          }

        // Each label stays inside its own button.
        const spill = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.sw-title__actions .sw-btn')]
            .filter((e) => e.getClientRects().length > 0)
            .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
            .map((e) => e.dataset.testid ?? e.className),
        );
        expect(spill).toEqual([]);

        // Room for a three-digit squall number (#13 today, #100 by spring) on the same line.
        const wide = await daily.evaluate((el) => {
          const node = [...el.childNodes].find(
            (n) => n.nodeType === Node.TEXT_NODE && /#\d+/.test(n.textContent ?? ''),
          );
          if (node) node.textContent = (node.textContent ?? '').replace(/#\d+/, '#888');
          return { sw: el.scrollWidth, cw: el.clientWidth, text: el.textContent ?? '' };
        });
        expect(wide.text).toContain('#888');
        expect(wide.sw, wide.text).toBeLessThanOrEqual(wide.cw + 1);
      });
    });
  }
}
