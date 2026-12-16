/**
 * glyph9 (critic8 P2): a kill preview on Bolt, Gust and Rime marks the target with a matte
 * skull over its plate and the X on its pips, and nothing white blooms over it. Finds a kill for
 * each ability in situation 2's opening by aiming at each legal target by touch at 844×390
 * until a plate shows its kill mark, and saves a shot for a human eye.
 * Screenshots (git-ignored) go to docs/design/screens/local/glyph9/ (`GLYPH9_TAG` names them).
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

const TAG = process.env.GLYPH9_TAG ?? 'after';
/** Situation 2 opens with a kill for each of Bolt, Gust and Rime (rules situations, line 1). */
const SITUATION = 2;
const NAMES: Record<string, RegExp> = { bolt: /^Bolt:/, gust: /^Gust:/, rime: /^Rime:/ };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function begin(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&situation=${SITUATION}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  const go = page.locator('button.sw-end__btn', { hasText: 'Begin' });
  if (await go.isVisible()) {
    await go.tap();
    await idle(page);
  }
}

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
    await frames(page);
    await page.waitForTimeout(40);
  }
  return last;
}

/**
 * Arm `ability` by touch and aim at each of its legal targets until a plate shows a kill.
 * True when one does (left aimed there); false when this seed's opening has none.
 */
async function aimAKill(page: Page, ability: string): Promise<boolean> {
  const legal = await page.evaluate(() => (window as unknown as Win).__sw.battle!.legal());
  const aims = legal.filter(
    (a): a is Extract<Action, { type: 'ability' }> => a.type === 'ability' && a.ability === ability,
  );
  if (aims.length === 0) return false;
  const unit = aims[0]!.unit;
  const who = unit[0]!.toUpperCase() + unit.slice(1);
  await page.getByRole('button', { name: new RegExp(`^${who},`) }).tap();
  await idle(page);
  await page.getByRole('button', { name: NAMES[ability]! }).tap();
  await frames(page);
  for (const a of aims) {
    const p = await tileAt(page, a.x, a.y);
    await page.touchscreen.tap(p.x, p.y);
    await frames(page);
    await frames(page);
    if ((await page.locator('.sw-hp[data-kill]').count()) > 0) return true;
  }
  return false;
}

test.describe('glyph9 kill previews at 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  for (const ability of ['bolt', 'gust', 'rime']) {
    test(`${ability}: a kill shows the X on the pips`, async ({ page }) => {
      await begin(page);
      expect(await aimAKill(page, ability), `a ${ability} kill`).toBe(true);
      await expect(page.locator('.sw-abil__confirm')).toBeVisible();
      await expect(page.locator('.sw-hp[data-kill]').first()).toBeAttached();
      await shot(page, `glyph9/${TAG}-${ability}-kill`);
    });
  }
});
