/**
 * onboard1 (D-030a/b): a first battle lost is not the end.
 *   - A fresh profile sees no "Replay the tutorial" (it has never met the tutorial).
 *   - The tutorial's battle (Millrace), lost: the loss says its cause in one line and offers
 *     "Try this battle again" with no way to end the run; the retry opens the same battle at
 *     deploy with the glass full, and nothing reaches the hub but run_begun.
 *   - A run's first battle (tutorial done), lost: the retry is offered once, beside "End the
 *     run"; the retried attempt reports nothing; lost again, there is no retry, and only then
 *     the hub hears one battle_ended and one run_ended.
 * The hub is the dev server's local fake (`?sw=fake`), behind the fixture's stub of the real one.
 * Run on its own: node scripts/e2e-lock.mjs run -- pnpm exec playwright test tests/e2e/onboard1.spec.ts
 */
import { expect, type Page, test } from './fixtures';
import { boot, DEV_URL, shot } from './helpers';

type SwEvent = { type: string; payload: Record<string, unknown> };
type Probe = {
  state(): {
    run: { glass: number; glassMax: number } | null;
    battle: { phase: string; mapId: string; glass: number; glassMax: number } | null;
  };
  busy(): boolean;
  skip(): void;
  dispatch(a: { type: string }): unknown;
};
type Win = { __sw: { battle?: Probe }; __swFake: { events(): SwEvent[] } };

const events = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__swFake.events().map((e) => e.type));

const W = 390;
const H = 844;

/** Play nothing: confirm the deploy, then end every turn until the result panel is up. */
async function loseByWaiting(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const p = (window as unknown as Win).__sw.battle;
      const panel = document.querySelector<HTMLElement>(
        '[data-testid="result-retry"], [data-testid="result-continue"]',
      );
      if (panel && panel.offsetParent !== null) return true;
      if (!p) return false;
      if (p.busy()) {
        p.skip();
        return false;
      }
      const phase = p.state().battle?.phase;
      if (phase === 'deploy') p.dispatch({ type: 'confirmDeploy' });
      else if (phase === 'player') p.dispatch({ type: 'endTurn' });
      return false;
    },
    undefined,
    { timeout: 90_000, polling: 150 },
  );
}

const atDeploy = (page: Page) =>
  page.waitForFunction(() => {
    const s = (window as unknown as Win).__sw.battle?.state();
    return s?.battle?.phase === 'deploy' && s.battle.glass === s.battle.glassMax;
  });

test('a lost first battle offers the retry: always in the tutorial, once in a run', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: W, height: H });
  await boot(page, `${DEV_URL}?sw=fake&seed=3`);

  // Fresh profile: no "Replay the tutorial" (D-030 critic: never met it).
  await expect(page.getByTestId('start')).toBeVisible();
  await expect(page.getByTestId('replay-tutorial')).toHaveCount(0);
  await shot(page, 'onboard1/title-fresh-390');

  // The tutorial's battle, on Millrace, lost.
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle?.mapId),
  ).toBe('millrace');
  await loseByWaiting(page);
  const retry = page.getByTestId('result-retry');
  await expect(retry).toBeVisible();
  await expect(retry).toHaveText('Try this battle again');
  await expect(page.getByTestId('result-end-run')).toHaveCount(0);
  const panel = page.locator('body');
  await expect(panel).toContainText(
    /\d+ houses? (was|were) hit on turn \d+\. End turn shows the count/,
  );
  await expect(panel).toContainText('This first battle is practice.');
  await expect(panel).not.toContainText('The run ends here');
  await expect(panel).not.toContainText('Lowmere');
  await shot(page, 'onboard1/tutorial-loss-390');
  expect(await events(page)).toEqual(['squallwright.run_begun']);

  // Again: the same battle, at deploy, the glass full; still nothing reported.
  await retry.click();
  await atDeploy(page);
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle?.mapId),
  ).toBe('millrace');
  expect(await events(page)).toEqual(['squallwright.run_begun']);

  // Now as a player who has finished the tutorial: a new run's first battle.
  await page.evaluate(() => {
    const key = 'thunderclap:squallwright:tutorial';
    const raw = localStorage.getItem(key) ?? '';
    localStorage.setItem(key, raw.replace('"finished":false', '"finished":true'));
  });
  await boot(page, `${DEV_URL}?sw=fake&seed=4`);
  await expect(page.getByTestId('replay-tutorial')).toBeVisible();
  await page.getByTestId('start').click();
  await page.getByTestId('new-run-confirm').click();
  await page.getByTestId('run-region-reedwater').click();
  await page.getByTestId('run-set-out').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  const before = (await events(page)).length;

  await loseByWaiting(page);
  await expect(page.getByTestId('result-retry')).toBeVisible();
  await expect(page.getByTestId('result-end-run')).toHaveText('End the run');
  await expect(panel).toContainText("A run's first battle can be played again, once.");
  await shot(page, 'onboard1/run-loss-once-390');
  await page.getByTestId('result-retry').click();
  await atDeploy(page);
  // The retried attempt reported nothing.
  expect((await events(page)).length).toBe(before);

  // Lost again: no second retry; the run ends, and only now the hub hears it, once.
  await loseByWaiting(page);
  await expect(page.getByTestId('result-continue')).toBeVisible();
  await expect(page.getByTestId('result-retry')).toHaveCount(0);
  await expect(panel).toContainText('The run ends here.');
  await shot(page, 'onboard1/run-loss-final-390');
  // The wide sizes last: a portrait battle entered after a resize from landscape logs a
  // [layout] overflow of the Almanac (open issue, not this lane's; see onboard1.md).
  await page.setViewportSize({ width: 1280, height: 720 });
  await shot(page, 'onboard1/run-loss-final-1280');
  await page.setViewportSize({ width: 667, height: 375 });
  await shot(page, 'onboard1/run-loss-final-667');
  await page.getByTestId('result-continue').click();
  await expect(page.locator('#app[data-scene="run"]')).toBeAttached();
  await expect
    .poll(async () => (await events(page)).slice(before))
    .toEqual(['squallwright.battle_ended', 'squallwright.run_ended']);
});
