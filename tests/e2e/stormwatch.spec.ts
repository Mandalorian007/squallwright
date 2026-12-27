/**
 * Stormwatch (D-028, docs/hub.md), the hub1 lane's checks:
 *   - the production build, with the hub URL on (D-029), shows Link Discord on the title and
 *     talks only to the hub origin from the title into a battle; the fixture answers that origin
 *     with a local stub, so e2e never reaches the live hub, and nothing else leaves the page;
 *   - on the dev server with the local fake hub (`?sw=fake`), play emits exactly the contract's
 *     events: `run_begun` on a new run, and one `battle_ended` for a Daily Squall, with
 *     `daily: true`, its date and the agreed keys (read from `window.__swFake`).
 * The UI (link, toasts, the run-end line) is the hubui lane's.
 */
import { expect, HUB_ORIGIN, test } from './fixtures';
import { boot, DEV_URL, PREVIEW_URL, pickDifficulty, skipPlaybackUntil } from './helpers';

type SwEvent = { type: string; payload: Record<string, unknown> };
type Win = { __swFake: { events(): SwEvent[] } };

const events = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as Win).__swFake.events());

test('the shipped build links Discord and talks only to the (stubbed) hub', async ({
  page,
  hub,
  foreign,
}) => {
  await boot(page, PREVIEW_URL);
  // Stormwatch is on (D-029): the title offers Link Discord, unsigned-in.
  await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
  await expect(page.getByTestId('link-discord')).toBeVisible();
  await expect(page.getByTestId('link-discord')).toContainText('Link Discord');
  await page.getByTestId('start').click();
  await pickDifficulty(page);
  await expect(page.locator('#app[data-scene="battle"], #app[data-scene="run"]')).toBeAttached();
  await page.waitForTimeout(2500);
  // Every hub request went to the fixture's stub of HUB_ORIGIN, never the network.
  for (const req of hub) expect(req).toContain(HUB_ORIGIN);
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
  await pickDifficulty(page);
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
