/**
 * Stormwatch (D-028, docs/workstreams/hub.md), the hub1 lane's checks:
 *   - the production build, with the hub URL null as shipped, asks nothing of the hub or any
 *     other origin from the title into a battle;
 *   - on the dev server with the local fake hub (`?sw=fake`), play emits exactly the contract's
 *     events: `run_begun` on a new run, and one `battle_ended` for a Daily Squall, with
 *     `daily: true`, its date and the agreed keys (read from `window.__swFake`).
 * The UI (link, toasts, the run-end line) is the hubui lane's.
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL, PREVIEW_URL, skipPlaybackUntil } from './helpers';

type SwEvent = { type: string; payload: Record<string, unknown> };
type Win = { __swFake: { events(): SwEvent[] } };

const events = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as Win).__swFake.events());

test('the shipped build asks nothing of the hub while its URL is null', async ({
  page,
  hub,
  foreign,
}) => {
  await boot(page, PREVIEW_URL);
  // No Discord anywhere on the shipped title (the UI is built only over an enabled client).
  await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
  await expect(page.locator('body')).not.toContainText(/Discord|Stormwatch/);
  await expect(page.locator('[data-testid^="discord"], [data-testid="link-discord"]')).toHaveCount(
    0,
  );
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="battle"], #app[data-scene="run"]')).toBeAttached();
  await page.waitForTimeout(2500);
  expect(hub).toEqual([]);
  expect(foreign).toEqual([]);
  expect(await page.evaluate(() => '__swFake' in window)).toBe(false);
});

test('with the fake hub, a new run and a Daily Squall emit the contract events', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await boot(page, `${DEV_URL}?sw=fake`);
  expect(await events(page)).toEqual([]);

  // A new run (into the tutorial's battle, which itself never reports): run_begun, empty.
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="battle"], #app[data-scene="run"]')).toBeAttached();
  await expect
    .poll(async () => (await events(page)).map((e) => e.type))
    .toEqual(['squallwright.run_begun']);
  expect((await events(page))[0].payload).toEqual({});

  // Back to the title (a reload keeps the fake's record), then today's squall, bot-played.
  await boot(page, `${DEV_URL}?sw=fake&bot=1`);
  await page.getByTestId('daily').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await skipPlaybackUntil(page, '[data-testid="daily-card"]', { timeout: 220_000 });
  await expect(page.getByTestId('daily-card')).toBeVisible({ timeout: 220_000 });

  const ended = (await events(page)).filter((e) => e.type === 'squallwright.battle_ended');
  expect(ended).toHaveLength(1);
  const p = ended[0].payload;
  const today = new Date().toISOString().slice(0, 10);
  expect(p.daily).toBe(true);
  expect(p.daily_date).toBe(today);
  expect(Object.keys(p).sort()).toEqual(
    [
      'won',
      'turns',
      'houses_lost',
      'glass_left',
      'kills',
      'wrights_down',
      'play_seconds',
      'region',
      'daily',
      'daily_date',
    ].sort(),
  );
  expect(['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay']).toContain(p.region);
  for (const k of ['turns', 'houses_lost', 'glass_left', 'kills', 'wrights_down', 'play_seconds']) {
    expect(Number.isInteger(p[k]), k).toBe(true);
    expect(p[k] as number, k).toBeGreaterThanOrEqual(0);
  }
  expect(typeof p.won).toBe('boolean');
  // Nothing else: no run_ended (the run was not finished), no second battle_ended.
  expect((await events(page)).map((e) => e.type)).toEqual([
    'squallwright.run_begun',
    'squallwright.battle_ended',
  ]);
});
