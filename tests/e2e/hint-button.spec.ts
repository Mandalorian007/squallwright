/**
 * The HUD's Hint button (polish wave 5): a tap, or Enter on the focused button, shows a hint
 * (the hinted wright is picked). The HUD's own button is the only path, so no fallback button
 * is added beside it.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames } from './helpers';

type Win = { __sw: { battle: { busy(): boolean; selection(): { unit: string | null } } | null } };

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

async function start(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&situation=1`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

const picked = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.selection().unit);

test.describe('the Hint button (844×390)', () => {
  test('a tap shows a hint, and there is no fallback button', async ({ page }) => {
    await start(page);
    await expect(page.locator('[data-action="hint"]')).toHaveCount(1);
    await expect(page.locator('.sw-hint-fallback')).toHaveCount(0);
    expect(await picked(page)).toBeNull();
    await page.locator('[data-action="hint"]').tap();
    await frames(page);
    await expect.poll(() => picked(page)).not.toBeNull();
  });

  test('Enter on the focused button shows a hint', async ({ page }) => {
    await start(page);
    await page.locator('[data-action="hint"]').focus();
    await page.keyboard.press('Enter');
    await frames(page);
    await expect.poll(() => picked(page)).not.toBeNull();
  });
});
