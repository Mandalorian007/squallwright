/**
 * D-031: a side corner tile half off the screen that holds something (a lit move tile once a hero
 * is picked) gets a small chevron on that screen edge. Board3 (D-032 refine3) crops phone
 * portrait's side tips again for 56 px tiles, but a pick pans her moves into view, so the corner
 * she can reach is on screen and no chevron shows. Landscape never crops.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

type Win = {
  __sw: {
    battle: {
      busy(): boolean;
      screenOf(x: number, y: number): { x: number; y: number };
      state(): { battle: { units: { id: string; x: number; y: number }[] } | null };
    } | null;
  };
};

async function ready(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=1`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

const at = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => (window as unknown as Win).__sw.battle!.screenOf(x!, y!), [x, y]);

/** Where Hesper stands on screen (seed 1 auto-deploys her beside the left corner, D-032). */
const hesper = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((v) => v.id === 'hesper')!;
    return p.screenOf(u.x, u.y);
  });

/** Past the hint's few-times-a-second check. */
const tick = (page: Page) => page.waitForTimeout(250);

test.describe('edge chevron, phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  // Board3: the side tips are cropped at rest; picking Hesper pans her corner move into view.
  test('a pick pans the corner she can reach on screen, so no chevron shows', async ({ page }) => {
    await ready(page);
    // Pick Hesper: the corner (0,7) is one of her lit move tiles.
    const h = await hesper(page);
    await page.touchscreen.tap(h.x, h.y);
    await tick(page);
    await tick(page);
    const corner = await at(page, 0, 7);
    expect(corner.x).toBeGreaterThan(20);
    await expect(page.locator('[data-testid="edge-hint"][data-on="true"]')).toHaveCount(0);
    await shot(page, 'edge-hint/portrait-pick');
  });
});

test.describe('edge chevron, phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('the whole board is on screen, so no chevron shows', async ({ page }) => {
    await ready(page);
    const h = await hesper(page);
    await page.touchscreen.tap(h.x, h.y);
    await tick(page);
    await expect(page.locator('[data-testid="edge-hint"][data-on="true"]')).toHaveCount(0);
  });
});
