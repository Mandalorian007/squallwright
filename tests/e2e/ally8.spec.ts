/**
 * ally8 (cold critic P0): a hero never dies silently. Situation 4, phone portrait:
 *
 *   - Hesper stands on the chasm's lip and Osric lines up a Gust behind her. The aimed preview
 *     marks her with a red skull "FALLS!" chip, turns the Gust panel and Confirm red, and Confirm
 *     says "Hesper falls!".
 *   - Confirmed, she goes with a beat: "HESPER DOWN" over the board, and her card shakes, then
 *     greys.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/ally8/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  busy(): boolean;
  dispatch(a: Action): void;
  skip(): void;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function act(page: Page, a: Action): Promise<void> {
  await page.evaluate((x) => (window as unknown as Win).__sw.battle!.dispatch(x), a);
  await page.evaluate(() => (window as unknown as Win).__sw.battle!.skip());
  await idle(page);
}

/** Tap a tile once the camera has stopped moving. */
async function tapTile(page: Page, x: number, y: number): Promise<void> {
  let last = { x: Number.NaN, y: Number.NaN };
  for (let i = 0; i < 60; i++) {
    const p = await page.evaluate(
      ([tx, ty]) => (window as unknown as Win).__sw.battle!.screenOf(tx!, ty!),
      [x, y],
    );
    if (Math.abs(p.x - last.x) < 0.25 && Math.abs(p.y - last.y) < 0.25) break;
    last = p;
    await frames(page);
  }
  await page.touchscreen.tap(last.x, last.y);
  await frames(page);
}

test.describe('ally8: a hero going down (390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the preview warns before Osric blows Hesper into the chasm, and she goes with a beat', async ({
    page,
  }) => {
    await boot(page, `${DEV_URL}?scene=battle&situation=4`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    await act(page, { type: 'move', unit: 'hesper', x: 4, y: 2 });
    await act(page, { type: 'move', unit: 'osric', x: 2, y: 2 });

    await page.getByRole('button', { name: /^Osric,/ }).tap();
    await page.locator('button.sw-abtn', { hasText: 'Gust' }).tap();
    await frames(page);
    // kit11 (D-033): Gust aims at the first unit in line (Hesper's own tile), not the next tile.
    await tapTile(page, 4, 2);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Win).__sw.battle!.selection().armed))
      .toMatchObject({ type: 'ability', unit: 'osric', ability: 'gust', x: 4, y: 2 });

    // The board: one red skull chip, on Hesper, that says how.
    const chip = page.locator('.sw-bdg--down');
    await expect(chip).toHaveCount(1);
    await expect(chip).toHaveText('FALLS!');
    await expect(chip).toBeVisible();
    const box = (await chip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    // The card: the Gust panel and Confirm go red, and Confirm names her.
    await expect(page.locator('button.sw-abtn[data-danger]')).toHaveCount(1);
    const confirm = page.locator('button.sw-abil__confirm');
    await expect(confirm).toHaveAttribute('data-danger', '');
    await expect(confirm.locator('.sw-abil__confirm-sub')).toHaveText('Hesper falls!');
    await expect(confirm).toHaveAttribute('aria-label', /Warning: Hesper falls!/);
    await shot(page, 'ally8/e2e-preview-falls');

    // Confirmed: the beat. "HESPER DOWN" pops; her card shakes, then greys.
    await confirm.tap();
    const pop = page.locator('.sw-pop[data-k="down"]:not([hidden])');
    await expect(pop).toHaveText('HESPER DOWN', { timeout: 5000 });
    const card = page.getByRole('button', { name: /^Hesper,/ });
    await expect(card).toHaveAttribute('data-downing', '');
    await shot(page, 'ally8/e2e-hesper-down');
    await idle(page);
    await expect(card).toHaveAttribute('data-state', 'down');
    const s = await page.evaluate(() => (window as unknown as Win).__sw.battle!.state());
    expect(s.battle!.units.some((u) => u.id === 'hesper')).toBe(false);
    // Nothing warns once she is gone.
    await expect(page.locator('.sw-bdg--down')).toHaveCount(0);
  });
});
