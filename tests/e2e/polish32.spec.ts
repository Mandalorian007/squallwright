/**
 * polish32 (panel23h-a, panel23h-b).
 *
 *  1. Larger text, reached the way a player does it (a fresh profile, Settings → Larger, Start,
 *     the first battle; no state injected): the weather card's "→ Next" forecast shows while the
 *     bonus goal is still pending, whole and inside the card. polish31's test forced the goal
 *     settled, a state the first turns never reach, so it passed while play showed no forecast.
 *     Landscape too, with the text size switched to Larger mid-battle from the pause sheet.
 *  2. 360x640 at Larger text: the 1★, 2★ and 3★ result cards keep Continue whole on screen.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to POLISH32_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}

const SHOTS = process.env.POLISH32_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw?.battle;
      if (!b) return false;
      if (b.busy()) b.skip();
      return !b.busy();
    },
    undefined,
    { timeout: 60_000 },
  );
  await frames(page);
}

/** A fresh profile: Settings → Larger (when asked) from the title, then Start into battle 1. */
async function firstBattle(page: Page, larger: boolean): Promise<void> {
  await boot(page, DEV_URL);
  if (larger) {
    await page.getByTestId('title-settings').click();
    await page.getByTestId('set-text-larger').click();
    await page.getByTestId('set-done').click();
  }
  await page.getByTestId('start').click();
  await intoBattle(page);
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await frames(page);
}

/** Through the run's set-out screens and the story card, as a player taps them, into battle. */
async function intoBattle(page: Page): Promise<void> {
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
      const x = page.getByTestId(id);
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

/** The forecast line is shown, not cut, and inside the weather card inside the top bar. */
async function forecastWhole(page: Page, sel: string): Promise<void> {
  const next = page.locator(sel);
  await expect(next).toBeVisible();
  const r = await page.evaluate((s) => {
    const n = document.querySelector<HTMLElement>(s)!;
    const t = n.getBoundingClientRect();
    const card = document.querySelector<HTMLElement>('.sw-alm')!.getBoundingClientRect();
    return {
      t: [t.left, t.top, t.right, t.bottom],
      c: [card.left, card.top, card.right, card.bottom],
      cut: n.scrollWidth > n.clientWidth + 1,
      text: n.textContent ?? '',
    };
  }, sel);
  expect(r.cut).toBe(false);
  expect(r.text.trim().length).toBeGreaterThan(2);
  expect(r.t[0]).toBeGreaterThanOrEqual(r.c[0] - 0.5);
  expect(r.t[1]).toBeGreaterThanOrEqual(r.c[1] - 0.5);
  expect(r.t[2]).toBeLessThanOrEqual(r.c[2] + 0.5);
  expect(r.t[3]).toBeLessThanOrEqual(r.c[3] + 0.5);
  expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
}

for (const [width, height] of [
  [390, 844],
  [360, 640],
] as const) {
  test.describe(`real play at Larger text, ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('the forecast shows beside the pending bonus pill', async ({ page }) => {
      test.setTimeout(120_000);
      await firstBattle(page, true);
      expect(await page.evaluate(() => document.documentElement.dataset.swText)).toBe('130');
      await expect(page.getByTestId('bonus-chip')).toHaveAttribute('data-state', 'pending');
      await forecastWhole(page, '[data-testid="weather-next"]');
      await snap(page, `01-forecast-pending-${width}x${height}`);
    });
  });
}

test.describe('real play, landscape 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('switched to Larger mid-battle, the forecast still shows', async ({ page }) => {
    test.setTimeout(120_000);
    await firstBattle(page, false);
    await forecastWhole(page, '.sw-alm__next');
    await page.getByRole('button', { name: copy('hud.pause.label') }).click();
    await page.getByTestId('pause-settings').click();
    await page.getByTestId('set-text-larger').click();
    await page.getByTestId('set-done').click();
    await expect(page.getByTestId('settings')).toHaveCount(0);
    const resume = page.getByRole('button', { name: copy('hud.pause.resume') });
    if (await resume.isVisible()) await resume.click();
    expect(await page.evaluate(() => document.documentElement.dataset.swText)).toBe('130');
    await page.evaluate(() => document.fonts.ready);
    await frames(page);
    await frames(page);
    await forecastWhole(page, '.sw-alm__next');
    await snap(page, '02-forecast-larger-844x390');
  });
});

test.describe('result cards at 360x640, Larger text', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  test('1★, 2★ and 3★ cards keep Continue on screen', async ({ page }) => {
    test.setTimeout(240_000);
    await firstBattle(page, true);
    // Three battles of the first run: won with 3★, then 1★ (a house hit, the bonus missed, as the
    // tester's battle 2), then 2★ (the bonus missed).
    for (const [i, stars] of [3, 1, 2].entries()) {
      if (i > 0) await intoBattle(page);
      await page.waitForFunction(
        () => {
          const b = (window as unknown as Win).__sw?.battle;
          if (!b) return false;
          if (b.busy()) {
            b.skip();
            return false;
          }
          const s = b.state().battle;
          if (s?.phase === 'player' && b.legal().some((a) => a.type === 'move')) return true;
          if (s?.phase === 'deploy') {
            const a = b.legal()[0];
            if (a) b.dispatch(a);
          }
          return false;
        },
        undefined,
        { timeout: 60_000, polling: 100 },
      );
      await page.evaluate((n) => {
        const b = (window as unknown as Win).__sw.battle!;
        const s = b.state().battle!;
        s.units = s.units.filter((u) => u.side !== 'drowned');
        s.spawns = [];
        s.spawnSchedule = s.spawnSchedule.map(() => 0);
        delete (s as { spawnCycle?: unknown }).spawnCycle;
        if (n < 3 && s.bonus) {
          (s.bonus as { failed?: boolean }).failed = true;
          if (s.bonus.kind === 'quick') s.turn = Math.max(s.turn, (s.bonus.turn ?? 0) + 1);
        }
        if (n < 2) s.stats.housesHit = 1;
        const move = b.legal().find((a) => a.type === 'move');
        if (move) b.dispatch(move);
      }, stars);
      await expect(page.locator('.sw-ribbon[data-tone="win"]')).toBeVisible({ timeout: 20_000 });
      const reward = page.locator('.sw-run[data-screen="reward"]');
      const go = page.locator('.sw-panel').getByRole('button').first();
      for (let k = 0; k < 40 && !(await reward.isVisible()); k++) {
        if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
        await page.waitForTimeout(500);
      }
      await expect(reward).toBeVisible();
      await expect(page.locator('.sw-run .sw-star[data-on]')).toHaveCount(stars);
      const cont = page.getByTestId('run-continue');
      await expect(cont).toBeVisible();
      // The card's words and pips have faded in.
      await page.waitForTimeout(1500);
      await frames(page);
      const box = (await cont.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `03-result-${stars}star-360x640`);
      if (i < 2) {
        await cont.click();
        await expect(reward).toBeHidden({ timeout: 20_000 });
      }
    }
  });
});
