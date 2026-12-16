/**
 * hud4: End turn names itself when it reads Confirm (a screen reader hears "Confirm end turn",
 * not a bare "Confirm"), in the dev scene `?scene=hud` on a short landscape phone. The boss
 * inspect card (chips, health pips, wounded) is covered in src/ui/hud.test.ts.
 *
 * In the battle scene (critic3): deploy says what to tap and places a wright on one tap; an
 * inspect card never covers the Almanac or the storm-glass and goes at the next tap. Screenshots
 * (git-ignored) go to docs/design/screens/local/hud4/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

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

async function openBattle(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

const battle = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle!);

/** Where a tile is on screen once the camera has stopped moving. */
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
    // Real frames between samples, so a render loop stalled under load is not "still".
    await frames(page);
    await page.waitForTimeout(40);
  }
  return last;
}

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await tileAt(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page);
}

const help = (page: Page) => page.locator('.sw-read');

const VIEWPORTS = [
  [844, 390],
  [667, 375],
  [390, 844],
  [360, 780],
] as const;

for (const [width, height] of VIEWPORTS) {
  test.describe(`battle at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('deploy: tap a wright, then a lit tile, and it stands there', async ({ page }) => {
      await openBattle(page, 'seed=7');
      const b = await battle(page);
      expect(b.phase).toBe('deploy');
      const wren = b.units.find((u) => u.id === 'wren')!;
      // A free deploy tile (one no wright stands on).
      const free = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const s = p.state().battle!;
        const a = p
          .legal()
          .find(
            (x) =>
              x.type === 'deploy' &&
              x.unit === 'wren' &&
              !s.units.some(
                (u) => u.x === (x as { x: number }).x && u.y === (x as { y: number }).y,
              ),
          ) as { x: number; y: number } | undefined;
        return a ? { x: a.x, y: a.y } : null;
      });
      expect(free).not.toBeNull();
      await tapTile(page, wren.x, wren.y);
      // A first battle keeps the tutorial's deploy cue on the help line; it says the same.
      await expect(help(page)).toContainText(/a lit tile/);
      // Nothing to move or aim yet: the panel says where to stand.
      await expect(page.locator('.sw-abil__hint')).toHaveText(/a lit tile to place Wren/);
      await expect(page.locator('.sw-abtn:visible')).toHaveCount(0);
      await shot(page, `hud4/e2e-${width}x${height}-deploy-picked`);
      await tapTile(page, free!.x, free!.y);
      await idle(page);
      const moved = (await battle(page)).units.find((u) => u.id === 'wren')!;
      expect({ x: moved.x, y: moved.y }).toEqual(free);
    });

    test('an inspect card leaves the Almanac and glass in sight, and goes at the next tap', async ({
      page,
    }) => {
      await openBattle(page, 'seed=7');
      await page.locator('button.sw-end__btn', { hasText: 'Begin' }).tap();
      await idle(page);
      const drowned = (await battle(page)).units.find((u) => u.side === 'drowned' && u.hp > 0)!;
      await tapTile(page, drowned.x, drowned.y);
      const card = page.locator('.sw-insp');
      await expect(card).toBeVisible();
      const box = (sel: string) =>
        page.evaluate((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return { l: r.left, t: r.top, r: r.right, b: r.bottom };
        }, sel);
      const c = await box('.sw-insp');
      for (const part of ['.sw-alm', '.sw-glass']) {
        await expect(page.locator(part)).toBeVisible();
        const r = await box(part);
        const hit = c.l < r.r - 0.5 && r.l < c.r - 0.5 && c.t < r.b - 0.5 && r.t < c.b - 0.5;
        expect(hit, `inspect card over ${part}`).toBe(false);
      }
      await shot(page, `hud4/e2e-${width}x${height}-inspect-battle`);
      // Any next press closes it: here, a tap on the Almanac (which opens its own sheet).
      await page.locator('.sw-glass').tap();
      await frames(page);
      await expect(card).toBeHidden();
    });
  });
}
