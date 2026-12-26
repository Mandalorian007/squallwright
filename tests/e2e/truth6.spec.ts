/**
 * truth6 (critic5): the board tells the truth about the hearts (the code's glass). A gust that
 * throws the siphon into a house costs a heart on Confirm; the preview says "Costs 1 heart now"
 * and hollows the mark it will take, and the hearts after Confirm are the hearts it forecast. Confirm
 * and Cancel keep one spot, at the foot of the left column, whatever the panel over them shows.
 * Screenshots (git-ignored) go to docs/design/screens/local/truth6/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityButton, boot, DEV_URL, frames, pastCalm, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

/**
 * Seed 12's first battle (Weir), auto-deployed (D-032) on length12's spread start: Osric opens at
 * (0,2), steps to (1,4), and his gust at (1,2) then throws a Drowned into a house.
 */
const STEP = { x: 1, y: 4 };
// kit11 (D-033): Gust aims at the first unit in line; d1 at (1,2) is hurled away from him into a house.
const GUST: Action = { type: 'ability', unit: 'osric', ability: 'gust', x: 1, y: 2 };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

/** The battle opens already deployed (D-032), straight into the player's turn. */
async function begin(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=12`);
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await idle(page);
  // calm16 (R-10.1b): past the calm opening turn; on turn 2 the Drowned stand where the gust
  // below expects them.
  await pastCalm(page);
}

const glassNow = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle!.glass);

async function tileAt(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  let last = { x: Number.NaN, y: Number.NaN };
  let still = 0;
  for (let i = 0; i < 60; i++) {
    const p = await page.evaluate(
      ([tx, ty]) => (window as unknown as Win).__sw.battle!.screenOf(tx!, ty!),
      [x, y],
    );
    still = Math.abs(p.x - last.x) < 0.25 && Math.abs(p.y - last.y) < 0.25 ? still + 1 : 0;
    if (still >= 2) return p;
    last = p;
    await frames(page);
    await page.waitForTimeout(40);
  }
  return last;
}

/** Where the commit row's buttons sit now (CSS px), by what they say. */
async function commitRow(page: Page): Promise<Record<string, { y: number; h: number; w: number }>> {
  return page.evaluate(() => {
    const out: Record<string, { y: number; h: number; w: number }> = {};
    for (const [k, sel] of [
      ['cancel', '.sw-abil__cancel'],
      ['confirm', '.sw-abil__confirm'],
      ['move', '.sw-abil__move'],
    ] as const) {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      out[k] = { y: Math.round(r.top), h: r.height, w: r.width };
    }
    return out;
  });
}

const VIEWPORTS = [
  [844, 390],
  [667, 375],
  [390, 844],
] as const;

for (const [width, height] of VIEWPORTS) {
  test.describe(`truth6 at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('Gust into a house forecasts the hearts Confirm takes', async ({ page }) => {
      await begin(page);
      const before = await glassNow(page);

      // Pick Osric (Move and Cancel up), and step him by touch: one tap moves him (taps2).
      await page.getByRole('button', { name: /^Osric,/ }).tap();
      await idle(page);
      const picked = await commitRow(page);
      {
        const t = await tileAt(page, STEP.x, STEP.y);
        await page.touchscreen.tap(t.x, t.y);
        await frames(page);
      }
      await idle(page);
      const osric = await page.evaluate(
        () =>
          (window as unknown as Win).__sw
            .battle!.state()
            .battle!.units.find((u) => u.id === 'osric')!,
      );
      expect({ x: osric.x, y: osric.y }).toEqual(STEP);
      const legal = await page.evaluate(() => (window as unknown as Win).__sw.battle!.legal());
      expect(legal).toContainEqual(GUST);
      expect(await glassNow(page)).toBe(before);

      if (
        (await page.locator('.sw-abil__cancel').count()) === 0 ||
        !(await page.locator('.sw-abil__cancel').isVisible())
      ) {
        await page.getByRole('button', { name: /^Osric,/ }).tap();
        await idle(page);
      }
      await abilityButton(page, 'Gust').tap();
      await frames(page);
      const aiming = await commitRow(page);
      const g = GUST as { x: number; y: number };
      const p = await tileAt(page, g.x, g.y);
      await page.touchscreen.tap(p.x, p.y);
      await frames(page);
      await expect(page.locator('.sw-abil__confirm')).toBeVisible();

      // The forecast: the line names the cost now, the meter hollows that many marks.
      await expect(page.locator('.sw-read')).toContainText(/^Costs the town 1 now · then /);
      const pending = await page.locator('.sw-glass__mark[data-pending]').count();
      expect(pending).toBe(1);
      const forecast = before - pending;
      await expect(page.locator('.sw-glass__num')).toHaveText(new RegExp(`^${forecast}/`));
      const waiting = await commitRow(page);
      await shot(page, `truth6/e2e-${width}x${height}-gust-preview`);

      // Confirm and Cancel hold one spot (critic5 P2), and every one is a thumb's width.
      if (width > height) {
        expect(aiming.cancel?.y, 'Cancel while aiming').toBe(picked.cancel?.y);
        expect(waiting.cancel?.y, 'Cancel while a target waits').toBe(aiming.cancel?.y);
      }
      // taps2 (critic-casual #7): Confirm never takes Move's slot; Move stays put under the thumb.
      // The portrait dock has no Move button (hud13): Confirm takes End turn's place there.
      if (width > height) {
        expect(waiting.move, 'Move still shown while a target waits').toBeDefined();
        expect(waiting.move?.y, 'Move holds its row').toBe(aiming.move?.y);
      } else {
        await expect(page.locator('.sw-end__btn')).toBeHidden();
      }
      for (const row of [picked, aiming, waiting]) {
        for (const [k, b] of Object.entries(row)) {
          expect(b.h, `${k} height`).toBeGreaterThanOrEqual(44);
          expect(b.w, `${k} width`).toBeGreaterThanOrEqual(44);
        }
      }

      // Confirm: the hearts are what the preview said they would be.
      await page.locator('.sw-abil__confirm').tap();
      await idle(page);
      expect(await glassNow(page)).toBe(forecast);
      await expect(page.locator('.sw-glass__num')).toHaveText(new RegExp(`^${forecast}/`));
      await expect(page.locator('.sw-glass__mark[data-pending]')).toHaveCount(0);
      await shot(page, `truth6/e2e-${width}x${height}-gust-result`);
    });
  });
}
