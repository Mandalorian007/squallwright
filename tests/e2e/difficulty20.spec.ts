/**
 * difficulty20 (R-14.7): the player picks how stormy a run is, once, when it begins, and can
 * change it later in Settings.
 *   - A new run asks "How stormy?" with Calm, Squall (lit, the default) and Tempest, one line
 *     each. Calm, picked, is saved and the run's first battle plays with the smaller waves.
 *   - The Settings sheet shows the same choice as a row; a change is saved at once and the
 *     note says it applies from the next battle.
 * The Stormwatch hub is stubbed by ./fixtures. Screenshots (git-ignored) go to
 * docs/design/screens/local/difficulty20/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, shot } from './helpers';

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

/** A player who has finished the tutorial, so a new run plays its full party. */
async function asVeteran(page: Page): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    const d = {
      version: 1,
      seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
      finished: true,
    };
    localStorage.setItem('thunderclap:squallwright:tutorial', JSON.stringify({ v: 1, t: 0, d }));
  });
  await boot(page, `${DEV_URL}?seed=7`);
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('a new run asks how stormy; Calm gives the first battle smaller waves', async ({ page }) => {
  await asVeteran(page);
  await page.getByTestId('start').click();
  const confirm = page.getByTestId('new-run-confirm');
  const picker = page.getByTestId('difficulty-picker');
  await expect(confirm.or(picker)).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();

  await expect(picker).toBeVisible();
  await expect(picker).toContainText('How stormy?');
  for (const id of ['calm', 'squall', 'tempest']) {
    await expect(page.getByTestId(`difficulty-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId('difficulty-squall')).toHaveAttribute('aria-pressed', 'true');
  await expect(picker).toContainText('Smaller waves.');
  await shot(page, 'difficulty20/picker-390');

  await page.getByTestId('difficulty-calm').click();
  await expect(picker).toHaveCount(0);
  expect(await savedLevel(page)).toBe('calm');

  const region = page.getByTestId('run-region-reedwater');
  const battle = page.locator('#app[data-scene="battle"]');
  await expect(region.or(battle)).toBeAttached();
  if (await region.isVisible()) {
    await region.click();
    await page.getByTestId('run-set-out').click();
  }
  await expect(battle).toBeAttached();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  const s = await page.evaluate(() => (window as unknown as Win).__sw.battle!.state());
  expect(s.run?.difficulty).toBe('calm');
  expect(s.battle?.difficulty).toBe('calm');
  expect(s.battle?.easy).toBe(true);
});

test('Back on the picker returns to the title and starts nothing', async ({ page }) => {
  await boot(page, DEV_URL);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('difficulty-picker')).toBeVisible();
  await page.getByTestId('difficulty-back').click();
  await expect(page.getByTestId('difficulty-picker')).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as Win).__sw.battle ?? null)).toBeNull();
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
  await expect(sheet.getByTestId('set-difficulty-note')).toContainText(
    'Changes apply from the next battle.',
  );
  expect(await savedLevel(page)).toBe('tempest');
  await sheet.getByTestId('set-difficulty-tempest').scrollIntoViewIfNeeded();
  await shot(page, 'difficulty20/settings-row-390');

  await page.reload();
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  await page.getByTestId('title-settings').click();
  await expect(page.getByTestId('set-difficulty-tempest')).toHaveAttribute('aria-pressed', 'true');
});
