/**
 * D-031: phone portrait crops the diamond's side tips (D-030c-2), so a side corner tile sits half
 * off the screen. When it holds something (here: a lit move tile once a hero is picked), a
 * small chevron marks that screen edge. Landscape shows the whole board, so it never shows one.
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

  test('a lit corner tile half off the screen gets a chevron on that edge', async ({ page }) => {
    await ready(page);
    const corner = await at(page, 0, 7);
    // The crop leaves the left corner tile's centre on the screen's edge.
    expect(corner.x).toBeLessThan(6);
    await tick(page);
    const left = page.locator('[data-testid="edge-hint"][data-side="left"]');
    const right = page.locator('[data-testid="edge-hint"][data-side="right"]');
    // Nothing on it yet: no chevron.
    await expect(left).not.toHaveAttribute('data-on', 'true');
    // Pick Hesper: the corner (0,7) is one of her lit move tiles.
    const h = await hesper(page);
    await page.touchscreen.tap(h.x, h.y);
    await expect(left).toHaveAttribute('data-on', 'true');
    await expect(right).not.toHaveAttribute('data-on', 'true');
    const box = (await left.boundingBox())!;
    expect(box.x).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - corner.y)).toBeLessThan(3);
    // Subtle and inert: small, and a tap lands on the tile under it, not on the mark.
    expect(box.width).toBeLessThanOrEqual(16);
    expect(await left.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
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
