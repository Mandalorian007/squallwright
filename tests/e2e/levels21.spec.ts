/**
 * levels21: replay value. Win a run battle, find it in the title's Battles list with its stars,
 * replay it outside the run, beat the record, and see the title's star total go up. 390x844.
 *
 * The wins use the dev probe: once the board is in play the test clears the shore (removes the
 * Drowned and the waves still to come) on the live state, then plays one legal move, so the
 * rules themselves end the battle as won and every real end-of-battle path runs. `housesHit` on
 * the first win makes it a 2-star win; the replay is clean, 3 stars.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/levels21/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  copy,
  copyPattern,
  DEV_URL,
  pastCalm,
  screen,
  shot,
} from './helpers';
import { anyOf } from './keys-b';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
    run: { state(): GameState } | null;
    keep(state: GameState): void;
    toTitle(): Promise<void>;
  };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tid = (page: Page, id: string) => page.getByTestId(id);

/** Play the battle on screen to a win: deploy, clear the shore, one move. */
async function winBattle(page: Page, housesHit: number): Promise<string> {
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  // Deploy (if the battle opens on it): any legal placement, until the board is in play.
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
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
  await pastCalm(page);
  const mapId = await page.evaluate((hits) => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    s.stats.housesHit = hits;
    // depth24 (D-087): the bonus goal (the third star) counts as met, so the stars stay
    // win + no house hit + bonus whatever map the run drew: 1 hit is 2 stars, a clean win 3.
    if (s.bonus) {
      const { failed: _failed, ...bonus } = s.bonus;
      s.bonus = { ...bonus, done: true };
    }
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
    return s.mapId;
  }, housesHit);
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      return b?.state().battle?.phase === 'won';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
  return mapId;
}

test('win a battle, replay it from the Battles list, beat the record', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    localStorage.clear();
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    // A player past the tutorial, so the run's battle is a plain one.
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  });
  await boot(page, DEV_URL);
  // Nothing won yet: no Battles button on a first-timer's title.
  await expect(tid(page, 'battles')).toHaveCount(0);

  // A real run: Start, the Reedwater, its first battle.
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'run')).toBeAttached();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  const mapId = await winBattle(page, 1);
  // The run goes on to its reward: the win counted in the run and in the record.
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
  const runBefore = await page.evaluate(() => (window as unknown as Win).__sw.run!.state().run);
  expect(runBefore?.stage).toBe('reward');
  // fix24a (panel23b): short of three stars, the reward says where the rest is.
  await expect(tid(page, 'run-replay-hint')).toHaveText(copy('flow.reward.replayHint'));
  await expect(tid(page, 'run-try-tempest')).toHaveCount(0);

  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'title-stars')).toHaveAttribute('data-stars', '2');
  await tid(page, 'battles').click();
  const list = tid(page, 'battle-list');
  await expect(list).toBeVisible();
  const row = tid(page, `battle-${mapId}`);
  await expect(row).toHaveAttribute('data-stars', '2');
  await expect(tid(page, 'battle-mill-dam')).toHaveAttribute('data-locked', '');
  // fix26b (panel23d #4): the row names the goal still to earn: the win hit a house.
  await expect(row.locator('.sw-levels__earn')).toHaveText(
    copy('words.stars.toEarnGoal', { goal: copy('battle.goal.houses') }),
  );
  await expect(tid(page, 'battle-list-total')).toContainText('2'); // literal: a number
  await animationsDone(page);
  await shot(page, 'levels21/list-390x844');

  // Replay it: a lone battle, no run, the run save untouched.
  await row.click();
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(
    (id) => (window as unknown as Win).__sw.battle?.state().battle?.mapId === id,
    mapId,
  );
  expect(await page.evaluate(() => (window as unknown as Win).__sw.battle!.state().run)).toBeNull();
  // fix23a (panel23 bug 3): one hero panel, no ghost of the first battle's.
  await expect(page.locator('.sw-hero-panel')).toHaveCount(1);
  const savedBefore = await page.evaluate(() =>
    localStorage.getItem('thunderclap:squallwright:run'),
  );
  await winBattle(page, 0);

  // The result: three stars, the best line with New best!, Replay / Back.
  const best = tid(page, 'replay-best');
  await expect(best).toBeVisible({ timeout: 20_000 });
  await expect(best).toHaveAttribute('data-best', '3');
  await expect(best).toContainText(copy('levels.newBest'));
  await expect(tid(page, 'replay-again')).toHaveText(copy('levels.replay'));
  await expect(tid(page, 'replay-back')).toHaveText(copy('levels.back'));
  await animationsDone(page);
  await shot(page, 'levels21/replay-result-390x844');
  // The run's save is exactly as it was.
  expect(await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:run'))).toBe(
    savedBefore,
  );

  // Replay plays it again from its start; Back returns to the list.
  await tid(page, 'replay-again').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw.battle?.state().battle?.turn === 1,
  );
  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'title-stars')).toHaveAttribute('data-stars', '3');
  await expect(tid(page, 'title-stars')).toHaveText('★ 3'); // literal: a glyph and a number, built in title.ts
  // Continue still offers the run, at its reward.
  await expect(tid(page, 'continue')).toBeVisible();
  await animationsDone(page);
  await shot(page, 'levels21/title-total-390x844');

  // Back from a replay's result opens the list over the title.
  await tid(page, 'battles').click();
  await tid(page, `battle-${mapId}`).click();
  await winBattle(page, 1);
  await expect(tid(page, 'replay-best')).toHaveAttribute('data-best', '3');
  await expect(tid(page, 'replay-best')).not.toContainText(copy('levels.newBest'));
  await tid(page, 'replay-back').click();
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'battle-list')).toBeVisible();
  await expect(tid(page, `battle-${mapId}`)).toHaveAttribute('data-stars', '3');
  await expect(tid(page, `battle-${mapId}`).locator('.sw-levels__earn')).toHaveCount(0);
});

test('fix24a: a three-star run win below Tempest offers it, opening Settings at the level', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    localStorage.clear();
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  });
  await boot(page, DEV_URL);
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'run')).toBeAttached();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await winBattle(page, 0);
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(tid(page, 'run-reward')).toBeVisible({ timeout: 20_000 });
  await expect(tid(page, 'run-replay-hint')).toHaveCount(0);
  const nudge = tid(page, 'run-try-tempest');
  await expect(nudge).toHaveText(
    copy('flow.reward.tryTempest', { level: copy('difficulty.levels.tempest.name') }),
  );
  await animationsDone(page);
  if (process.env.FIX24A_SHOTS)
    await page.screenshot({ path: `${process.env.FIX24A_SHOTS}/after-reward-3star.png` });
  await nudge.tap();
  await expect(tid(page, 'set-difficulty-note')).toBeVisible();
  // fix25a (panel23c bug 1): the sheet opens above the reward card, so its Difficulty row takes
  // the tap (it was under the card: the tap landed on the card and did nothing).
  const tempest = tid(page, 'set-difficulty-tempest');
  await tempest.scrollIntoViewIfNeeded();
  await animationsDone(page);
  const topIsSheet = await tempest.evaluate((b) => {
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!hit && (hit === b || b.contains(hit));
  });
  expect(topIsSheet).toBe(true);
  await tempest.tap();
  await expect(tempest).toHaveAttribute('aria-pressed', 'true');
  await tid(page, 'set-done').tap();
  await expect(tid(page, 'settings')).toHaveCount(0);
  // Back on the result, the nudge gone (the level is Tempest now) and Continue still there.
  await expect(tid(page, 'run-reward')).toBeVisible();
  await expect(tid(page, 'run-try-tempest')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as Win).__sw.run!.state().run?.stage)).toBe(
    'reward',
  );
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('thunderclap:squallwright:settings') ?? '{}')?.d
          ?.difficulty,
    ),
  ).toBe('tempest');
});

test('Reset progress clears the battle record', async ({ page }) => {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'thunderclap:squallwright:battles',
      JSON.stringify({ v: 1, t: 0, d: { version: 1, best: { weir: 3 } } }),
    );
  });
  await boot(page, DEV_URL);
  await expect(tid(page, 'title-stars')).toHaveText('★ 3'); // literal: a glyph and a number, built in title.ts
  await tid(page, 'title-settings').click();
  await tid(page, 'set-reset').click();
  await Promise.all([page.waitForEvent('load'), tid(page, 'reset-confirm').click()]);
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  await expect(tid(page, 'battles')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:battles'))).toBe(
    null,
  );
});
