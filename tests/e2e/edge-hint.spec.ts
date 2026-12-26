/**
 * D-031: a side corner tile half off the screen that holds something (a lit move tile once a hero
 * is picked) gets a small chevron on that screen edge. Frame8 brings the portrait crop back at
 * 12 px (rough5 had dropped it): the corner she can reach keeps its centre on screen, so it is
 * tappable, and its cut side earns the chevron. Frame9: the crop only cuts an empty tip (a house,
 * unit or spawn there shows whole); a lit move tile on a tip still may be cut, so the chevron
 * stays. Landscape shows the whole board: no chevron.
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

  // Frame8: her corner move keeps its centre on screen, and the chevron marks its cut side.
  test('the corner she can reach is tappable, and a chevron marks its cut side', async ({
    page,
  }) => {
    await ready(page);
    // calm16 (R-10.1b): past the calm turn, whose opening mark on the far tip (7,1) the portrait
    // crop keeps whole; from the first rise the crop pans to a pick as before.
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
    expect(corner.x).toBeGreaterThanOrEqual(1.5);
    // The hint's own rule (overhang): more than a quarter of the half-width off the edge.
    const cut = corner.x - half < -half * 0.25;
    await expect(page.locator('[data-testid="edge-hint"][data-on="true"]')).toHaveCount(
      cut ? 1 : 0,
    );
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
