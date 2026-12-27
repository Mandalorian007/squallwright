/**
 * difficulty20 (R-14.7): the player picks how stormy runs are, once, and can change it later in
 * Settings.
 *   - A first-timer's first run (the tutorial) never asks. The first new run after a run has
 *     been played asks "How stormy?" once (Calm, Squall lit, Tempest; one line each); Calm,
 *     picked, is saved and the run's battles play with the smaller waves. Later runs start
 *     straight away at the saved level.
 *   - The Settings sheet shows the same choice as a row; a change is saved at once and the
 *     note says it applies from the next battle.
 * The Stormwatch hub is stubbed by ./fixtures. Screenshots (git-ignored) go to
 * docs/design/screens/local/difficulty20/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, shot } from './helpers';

const KEY = 'thunderclap:squallwright:settings';

type Battle = { mapId: string; easy?: boolean; difficulty?: string } | null;
type Win = {
  __sw: {
    battle?: { state(): { run: { difficulty?: string } | null; battle: Battle } } | null;
  };
};

const savedLevel = (page: Page): Promise<string | null> =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? ((JSON.parse(raw).d as { difficulty?: string }).difficulty ?? null) : null;
  }, KEY);

type Probe = { toTitle(): Promise<void> };

const picker = (page: Page) => page.getByTestId('difficulty-picker');

/** Title → Start (confirming a new run over a saved one, if asked). */
async function startNewRun(page: Page): Promise<void> {
  await page.getByTestId('start').click();
  const confirm = page.getByTestId('new-run-confirm');
  if (await confirm.isVisible({ timeout: 1500 }).catch(() => false)) await confirm.click();
}

/** The sheet does not come up: the new run (its map, or its first battle) does. */
async function noPicker(page: Page): Promise<void> {
  const run = page.locator('#app[data-scene="run"], #app[data-scene="battle"]');
  await expect(run).toBeAttached();
  await page.waitForTimeout(500); // sleep-ok: checks the sheet never comes up; no state to wait on
  await expect(picker(page)).toHaveCount(0);
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('asked once: not on the first run, once on the second, not on the third', async ({ page }) => {
  // Run 1, a first-timer: Start goes straight to the tutorial's battle.
  await boot(page, `${DEV_URL}?seed=7`);
  await page.getByTestId('start').click();
  await noPicker(page);
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();

  // The tutorial done; back at the title.
  await page.evaluate(() => {
    const d = {
      version: 1,
      seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
      finished: true,
    };
    localStorage.setItem('thunderclap:squallwright:tutorial', JSON.stringify({ v: 1, t: 0, d }));
  });
  await boot(page, `${DEV_URL}?seed=8`);

  // Run 2: the one ask.
  await startNewRun(page);
  await expect(picker(page)).toBeVisible();
  await expect(picker(page)).toContainText(copy('difficulty.title'));
  for (const id of ['calm', 'squall', 'tempest']) {
    await expect(page.getByTestId(`difficulty-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId('difficulty-squall')).toHaveAttribute('aria-pressed', 'true');
  await expect(picker(page)).toContainText(copy('difficulty.levels.calm.line'));
  await shot(page, 'difficulty20/picker-390');
  await page.getByTestId('difficulty-calm').click();
  await expect(picker(page)).toHaveCount(0);
  expect(await savedLevel(page)).toBe('calm');

  await page.getByTestId('run-region-reedwater').click();
  await page.getByTestId('run-set-out').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  const s = await page.evaluate(() => (window as unknown as Win).__sw.battle!.state());
  expect(s.run?.difficulty).toBe('calm');
  expect(s.battle?.difficulty).toBe('calm');
  expect(s.battle?.easy).toBe(true);

  // Run 3: straight in, at the saved level.
  await page.evaluate(() => (window as unknown as { __sw: Probe }).__sw.toTitle());
  await startNewRun(page);
  await noPicker(page);
  expect(await savedLevel(page)).toBe('calm');
});

test('Back on the sheet returns to the title, starts nothing, and asks again next time', async ({
  page,
}) => {
  // A player with a run behind them (one New run noted in the records), not yet asked.
  await boot(page, DEV_URL);
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await boot(page, DEV_URL);
  await startNewRun(page);
  await expect(picker(page)).toBeVisible();
  await page.getByTestId('difficulty-back').click();
  await expect(picker(page)).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible();
  await startNewRun(page);
  await expect(picker(page)).toBeVisible();
});

test('Settings shows the level as a row, saves a change and says when it applies', async ({
  page,
}) => {
  await boot(page, DEV_URL);
  await page.getByTestId('title-settings').click();
  const sheet = page.getByTestId('settings');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId('set-difficulty-squall')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByTestId('set-difficulty-tempest').click();
  await expect(sheet.getByTestId('set-difficulty-tempest')).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByTestId('set-difficulty-note')).toContainText(copy('difficulty.change'));
  expect(await savedLevel(page)).toBe('tempest');
  await shot(page, 'difficulty20/settings-row-390');

  await page.reload();
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  await page.getByTestId('title-settings').click();
  await expect(page.getByTestId('set-difficulty-tempest')).toHaveAttribute('aria-pressed', 'true');
});
