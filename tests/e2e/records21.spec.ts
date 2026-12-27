/**
 * records21: the title's Records page, with the Stormwatch hub off (the dev server's default).
 * A first-timer sees no Records button; after a won run battle the page counts it (runs started,
 * battles won, Drowned beaten, stars) and shows Weather Written earned; Reset progress clears it.
 * The win uses the dev probe as levels21.spec.ts does: clear the shore, one legal move. 390x844.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/records21/.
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

test('a won battle shows on the Records page; Reset progress clears it', async ({ page }) => {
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
  // A brand-new player: no Records yet.
  await expect(tid(page, 'title-records')).toHaveCount(0);

  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'run')).toBeAttached();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await winBattle(page, 1);
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });

  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'title-records')).toBeVisible();
  await animationsDone(page);
  await shot(page, 'records21/title-390x844');
  await tid(page, 'title-records').click();
  const sheet = tid(page, 'records');
  await expect(sheet).toBeVisible();
  await expect(tid(page, 'records-runsStarted')).toHaveAttribute('data-value', '1');
  await expect(tid(page, 'records-battlesWon')).toHaveAttribute('data-value', '1');
  await expect(tid(page, 'records-runsWon')).toHaveAttribute('data-value', '0');
  await expect(tid(page, 'records-stars')).toHaveAttribute('data-value', '2');
  await expect(tid(page, 'records-drownedBeaten')).toBeVisible();
  await expect(tid(page, 'ach-first_win')).toHaveAttribute('data-earned', '');
  await expect(tid(page, 'ach-engine')).not.toHaveAttribute('data-earned', '');
  await expect(tid(page, 'records-ach-count')).toContainText('1/'); // literal: a count, built in records-page.ts
  // The sheet fits the phone: the Done button is on screen.
  await expect(tid(page, 'records-done')).toBeInViewport();
  await animationsDone(page);
  await shot(page, 'records21/records-390x844');
  await tid(page, 'records-done').click();
  await expect(sheet).toHaveCount(0);

  // Reset progress empties the record: the Records button is gone again.
  await tid(page, 'title-settings').click();
  await tid(page, 'set-reset').click();
  await Promise.all([page.waitForEvent('load'), tid(page, 'reset-confirm').click()]);
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  await expect(tid(page, 'title-records')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:records'))).toBe(
    null,
  );
});
