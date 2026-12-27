/**
 * boardspace: phone portrait's hero panel. The width binds the board on an upright phone, so the
 * camera keeps the spare height at the foot of the board's space for a calm card: "Pick a hero"
 * with each hero's name and verb, then the picked hero's face, health and what they can still
 * do, and once a target waits, what the action will do. It never covers the board or the dock,
 * the tiles keep their size, and landscape shows no panel.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, cameraStill, copy, DEV_URL, frames, pastCalm, shot } from './helpers';

type Win = {
  __sw: {
    battle: {
      busy(): boolean;
      screenOf(x: number, y: number): { x: number; y: number };
      state(): {
        battle: { units: { id: string; side: string; x: number; y: number }[] } | null;
      };
    } | null;
  };
};

/** The computed text colour of the first element matching `sel`. */
function colour(page: Page, sel: string): Promise<string> {
  return page
    .locator(sel)
    .first()
    .evaluate((el) => getComputedStyle(el).color);
}

async function ready(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=7`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await pastCalm(page);
  await frames(page);
  await cameraStill(page);
}

/** The board's land on screen: its four corner tiles' centres, and a tile's width. */
const land = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const near = p.screenOf(7, 7);
    const far = p.screenOf(0, 0);
    const tw = Math.abs(p.screenOf(1, 0).x - p.screenOf(0, 1).x);
    return { near: near.y, far: far.y, tw };
  });

const box = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    });

for (const [w, h] of [
  [360, 780],
  [390, 844],
  [430, 932],
] as const) {
  test.describe(`hero panel, phone portrait ${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });

    test('sits between the board and the dock, idle then picked', async ({ page }) => {
      await ready(page);
      const panel = page.locator('.sw-hero-panel');
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute('data-mode', 'idle');
      await expect(panel).toContainText(copy('heroPanel.pick'));
      const L = await land(page);
      // frame18's tile sizes hold: the panel's room comes out of spare height only. flow23 (D-085):
      // the whole corner tile makes every tile a little smaller (390 → ~48.75 px).
      expect(L.tw).toBeGreaterThanOrEqual(w === 360 ? 44.5 : w === 390 ? 48 : 53);
      const p = await box(page, '.sw-hero-panel');
      // Under the near corner tile's foot (half a tile down plus the island's side), over the dock.
      expect(p.top).toBeGreaterThan(L.near + L.tw * 0.45);
      const dock = await box(page, '.sw-wcard');
      expect(p.bottom).toBeLessThanOrEqual(dock.top);
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.right).toBeLessThanOrEqual(w);

      // A chip picks its hero, as the dock's face does.
      const id = await page.evaluate(
        () =>
          (window as unknown as Win).__sw
            .battle!.state()
            .battle!.units.find((u) => u.side === 'wright')!.id,
      );
      await page.locator(`.sw-hero-panel__pick[data-wright="${id}"]`).tap();
      await frames(page);
      await expect(panel).toHaveAttribute('data-mode', 'hero');
      await expect(panel).toHaveAttribute('data-wright', id);
      await expect(page.locator('.sw-hero-panel__hearts > span')).not.toHaveCount(0);
      // polish22: the panel's hearts are the dock badge's rose heart, never cream.
      expect(await colour(page, '.sw-hero-panel__hearts')).toBe(
        await colour(page, '.sw-wcard__heart'),
      );
      await expect(page.locator('.sw-hero-panel__line')).toHaveText(/\S/);
      // Picked, it still clears the ability card under it.
      const p2 = await box(page, '.sw-hero-panel');
      const kit = await box(page, '.sw-kit');
      expect(p2.bottom).toBeLessThanOrEqual(kit.top + 0.5);
      await shot(page, `hero-panel-${w}`);
    });
  });
}

test.describe('hero panel, phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('landscape has no hero panel', async ({ page }) => {
    await ready(page);
    await expect(page.locator('.sw-hero-panel')).toBeHidden();
    // polish22: the cards' health is the portrait badge's rose heart, not green dots.
    const pip = page.locator('.sw-wcard .sw-pip').first();
    await expect(pip).toBeVisible();
    expect(await colour(page, '.sw-wcard .sw-pip')).toBe(await colour(page, '.sw-wcard__heart'));
    expect(await pip.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      'rgba(0, 0, 0, 0)',
    );
    await shot(page, 'hero-panel-landscape-cards');
  });
});
