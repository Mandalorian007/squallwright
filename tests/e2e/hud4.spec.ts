/**
 * hud4: End turn names itself when it reads Confirm (a screen reader hears "Confirm end turn",
 * not a bare "Confirm"), in the dev scene `?scene=hud` on a short landscape phone. The boss
 * inspect card (chips, health pips, wounded) is covered in src/ui/hud.test.ts.
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL } from './helpers';

test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

test('End turn reads Confirm with a spoken name', async ({ page }) => {
  await boot(page, `${DEV_URL}?scene=hud`);
  const end = page.locator('button.sw-end__btn');
  await expect(end).toBeVisible();
  await expect(end).not.toHaveAttribute('aria-label', /.+/);
  await end.tap();
  await expect(end).toContainText('Confirm');
  await expect(page.getByRole('button', { name: 'Confirm end turn' })).toBeVisible();
});
