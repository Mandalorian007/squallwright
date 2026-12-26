/**
 * D-031: a side corner tile partly off the screen that holds something (a lit move tile once a
 * hero is picked) gets a small chevron on that screen edge. camera17 (D-030d): nothing pans on a
 * pick. frame18: portrait lets the side corner tiles' tips run off the screen (their centres stay
 * a quarter tile in), so the corner she can reach is lit, tappable at its centre, and marked by
 * the chevron. Landscape shows the whole board: no chevron.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, pastCalm, shot } from './helpers';

type Win = {
  __sw: {
    battle: {
      busy(): boolean;
      screenOf(x: number, y: number): { x: number; y: number };
      state(): { battle: { units: { id: string; x: number; y: number }[] } | null };
      legal(): { type: string; unit?: string; x?: number; y?: number }[];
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

/** Where Hesper stands on screen (seed 1 auto-deploys her, D-032). */
const hesper = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((v) => v.id === 'hesper')!;
    return p.screenOf(u.x, u.y);
  });

/**
 * Where the hero who can step onto the left corner (0,7) stands on screen. length12 spread the
 * starts, so it is no longer Hesper on seed 1 (Osric, today): pick whoever it is.
 */
const cornerHero = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const step = p.legal().find((a) => a.type === 'move' && a.x === 0 && a.y === 7);
    const u = p.state().battle!.units.find((v) => v.id === step?.unit);
    return u ? p.screenOf(u.x, u.y) : null;
  });

/** Past the hint's few-times-a-second check. */
const tick = (page: Page) => page.waitForTimeout(250);

test.describe('edge chevron, phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  // frame18: the corner's tip runs off the screen, its centre stays on it, and the chevron marks it.
  test('the corner she can reach is lit on screen, and its cropped tip gets a chevron', async ({
    page,
  }) => {
    await ready(page);
    await pastCalm(page);
    await page.waitForTimeout(800);
    // Pick the hero the corner (0,7) is a lit move tile for.
    const h = await cornerHero(page);
    expect(h).not.toBeNull();
    await page.touchscreen.tap(h!.x, h!.y);
    await tick(page);
    await tick(page);
    const corner = await at(page, 0, 7);
    const next = await at(page, 1, 7);
    const half = Math.abs(next.x - corner.x);
    // Its centre is a quarter tile (half a half-width) in from the left edge; only its tip is off.
    expect(corner.x).toBeGreaterThanOrEqual(half / 2 - 0.5);
    expect(corner.x - half).toBeLessThan(0);
    // The next tile in is whole.
    expect(next.x - half).toBeGreaterThanOrEqual(-0.5);
    await expect(
      page.locator('[data-testid="edge-hint"][data-on="true"][data-side="left"]'),
    ).toHaveCount(1);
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
