/**
 * The HUD's tutorial hooks and top band (D-023), in the dev scene `?scene=hud` on a short
 * landscape phone: `highlight(part)` outlines one part, the help line is a 44 px tap target that
 * raises `helpTap`, and the turn banner stays inside the top band, above the board's space.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/hud2/.
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
interface SwHud {
  fire(name: string): void;
  highlight(part: string | null): void;
  safeInsets(): Insets;
  setHelp(text: string | null): void;
  log: string[];
}
type Win = { __swHud: SwHud };

test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

test('highlight, help tap and the banner in the top band', async ({ page }) => {
  await boot(page, `${DEV_URL}?scene=hud`);
  await page.waitForFunction(() => (window as unknown as Win).__swHud != null);

  // One part at a time, cleared with null.
  await page.evaluate(() => (window as unknown as Win).__swHud.highlight('almanac'));
  await expect(page.locator('[data-hl]')).toHaveCount(1);
  await expect(page.locator('.sw-alm')).toHaveAttribute('data-hl', '');
  await page.evaluate(() => (window as unknown as Win).__swHud.highlight('endTurn'));
  await expect(page.locator('button.sw-end__btn')).toHaveAttribute('data-hl', '');
  await expect(page.locator('[data-hl]')).toHaveCount(1);

  // The help line: tappable, at least 44 px high, raises helpTap.
  await page.evaluate(() =>
    (window as unknown as Win).__swHud.setHelp(
      'Orange shows where each Drowned will strike after your move. Every hit is shown first.',
    ),
  );
  const help = page.getByRole('button', { name: /Orange shows where/ }); // literal: the test sets this help text itself
  await expect(help).toBeVisible();
  const hb = await help.boundingBox();
  expect(hb?.height ?? 0).toBeGreaterThanOrEqual(44);
  await shot(page, 'hud2/e2e-667x375-help');
  await help.tap();
  expect(await page.evaluate(() => (window as unknown as Win).__swHud.log)).toContain('helpTap');

  // The banner sits in the top band: its foot is at or above the board's space.
  const insets = await page.evaluate(() => (window as unknown as Win).__swHud.safeInsets());
  expect(insets.top).toBeGreaterThanOrEqual(44);
  expect(insets.left).toBeGreaterThan(0);
  await page.evaluate(() => (window as unknown as Win).__swHud.fire('banner'));
  await frames(page);
  const bb = await page.locator('.sw-banner').boundingBox();
  expect(bb).not.toBeNull();
  expect((bb?.y ?? 0) + (bb?.height ?? 0)).toBeLessThanOrEqual(insets.top + 0.5);
  await page.evaluate(() => (window as unknown as Win).__swHud.highlight(null));
  await expect(page.locator('[data-hl]')).toHaveCount(0);
});
