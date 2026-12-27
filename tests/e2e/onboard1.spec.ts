/**
 * onboard1 (D-030a/b, D-032): a lost battle is never the end unless the player says so.
 *   - A fresh profile sees no "Replay the tutorial" (it has never met the tutorial).
 *   - The tutorial's battle (Millrace), lost: the loss says its cause in one line and offers
 *     "Try again" with no way to end the run; the retry opens the same battle at its start with
 *     the hearts full, and nothing reaches the hub but run_begun.
 *   - A run's first battle (tutorial done), lost: "Try again" beside "Give up the run", with no
 *     limit (D-032); the retried attempts report nothing; only Give up the run ends it, and only
 *     then the hub hears one battle_ended and one run_ended.
 * The hub is the dev server's local fake (`?sw=fake`), behind the fixture's stub of the real one.
 */
import { expect, type Page, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, pickDifficulty, shot } from './helpers';
import { anyOf, LOSS_CAUSE } from './keys-b';

type SwEvent = { type: string; payload: Record<string, unknown> };
type Probe = {
  state(): {
    run: { glass: number; glassMax: number } | null;
    battle: {
      phase: string;
      mapId: string;
      turn: number;
      glass: number;
      glassMax: number;
    } | null;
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

/** Play nothing: end every turn (confirming a deploy, if any) until the result panel is up. */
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

/** The battle at its start again (D-032: already deployed, turn 1), with `glass` hearts. */
const atStart = (page: Page, glass: number) =>
  page.waitForFunction((glass) => {
    const s = (window as unknown as Win).__sw.battle?.state();
    return s?.battle?.phase === 'player' && s.battle.turn === 1 && s.battle.glass === glass;
  }, glass);

test('a lost battle offers Try again: always, and only Give up the run ends a run', async ({
  page,
}) => {
  test.setTimeout(240_000);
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
  const full = await page.evaluate(
    () => (window as unknown as Win).__sw.battle!.state().battle!.glassMax,
  );
  expect(full).toBe(10);
  // roster16: two beetles can't empty ten hearts, so the saved battle is left on one heart and
  // the page reloaded (once: the init script writes it on the first load only). The retry slot
  // still holds the battle's start, full hearts and all.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('thunderclap:squallwright:run')))
    .toContain('millrace');
  const raw = await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:run')!);
  const env = JSON.parse(raw);
  env.d.state.battle.glass = 1;
  env.d.state.run.glass = 1;
  await page.context().addInitScript((saved: string) => {
    if (sessionStorage.getItem('onboard1-one-heart')) return;
    sessionStorage.setItem('onboard1-one-heart', '1');
    localStorage.setItem('thunderclap:squallwright:run', saved);
  }, JSON.stringify(env));
  await boot(page, `${DEV_URL}?sw=fake&seed=3`);
  await page.getByTestId('continue').click();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  await loseByWaiting(page);
  const retry = page.getByTestId('result-retry');
  await expect(retry).toBeVisible();
  await expect(retry).toHaveText(copy('words.retry'));
  await expect(page.getByTestId('result-end-run')).toHaveCount(0);
  const panel = page.locator('body');
  // refine3 #10: "So close!" only for a real near miss; a lost-by-waiting battle usually isn't.
  await expect(page.locator('.sw-panel')).toContainText(
    anyOf(copyPattern('words.result.near'), copyPattern('words.result.lost')),
  );
  await expect(panel).toContainText(LOSS_CAUSE);
  await expect(panel).toContainText(copy('words.foot.practice'));
  await expect(panel).not.toContainText(copy('words.foot.runLost'));
  await expect(panel).not.toContainText(copy('flow.strip.home'));
  await shot(page, 'onboard1/tutorial-loss-390');
  expect(await events(page)).toEqual(['squallwright.run_begun']);

  // Again: the same battle, at its start, the hearts full; still nothing reported.
  await retry.click();
  await atStart(page, full);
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
  // fix23a (panel23): "Replay the tutorial" never runs under the version text.
  const link = await page.getByTestId('replay-tutorial').boundingBox();
  const ver = await page.locator('.sw-title__version').boundingBox();
  expect(link && ver).toBeTruthy();
  if (link && ver) {
    const apart =
      link.x + link.width <= ver.x ||
      ver.x + ver.width <= link.x ||
      link.y + link.height <= ver.y ||
      ver.y + ver.height <= link.y;
    expect(apart, JSON.stringify({ link, ver })).toBe(true);
  }
  await page.getByTestId('start').click();
  await page.getByTestId('new-run-confirm').click();
  await pickDifficulty(page);
  await page.getByTestId('run-region-reedwater').click();
  await page.getByTestId('run-set-out').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  const before = (await events(page)).length;

  // Lost twice, retried twice: D-032 has no limit, and a retry reports nothing.
  for (let attempt = 0; attempt < 2; attempt++) {
    await loseByWaiting(page);
    await expect(page.getByTestId('result-retry')).toHaveText(copy('words.retry'));
    await expect(page.getByTestId('result-end-run')).toHaveText(copy('words.giveUp'));
    await expect(panel).toContainText(copy('words.foot.retry'));
    if (attempt === 0) await shot(page, 'onboard1/run-loss-390');
    await page.getByTestId('result-retry').click();
    await atStart(page, full);
    expect((await events(page)).length).toBe(before);
  }

  // Lost a third time, and given up: only now the hub hears it, once.
  await loseByWaiting(page);
  await expect(page.getByTestId('result-end-run')).toBeVisible();
  // The wide sizes last: a portrait battle entered after a resize from landscape could log a
  // [layout] overflow (see onboard1.md).
  await page.setViewportSize({ width: 1280, height: 720 });
  await shot(page, 'onboard1/run-loss-1280');
  await page.setViewportSize({ width: 667, height: 375 });
  await shot(page, 'onboard1/run-loss-667');
  await page.getByTestId('result-end-run').click();
  await expect(page.locator('#app[data-scene="run"]')).toBeAttached();
  await expect(page.getByTestId('run-lost')).toBeVisible();
  await expect
    .poll(async () => (await events(page)).slice(before))
    .toEqual(['squallwright.battle_ended', 'squallwright.run_ended']);
});
