/**
 * feel27: the win has a beat of its own and the reward shows where the stars go. A real run's
 * first battle, won through the dev probe: the gold "town safe" ribbon rides before the result,
 * the reward's unlock meter lights a pip per star just earned, and the road ahead counts the
 * battles to the boss. Once more under reduced motion: the same words, nothing animated. 390x844.
 *
 * Screenshots go to FEEL27_SHOTS when set, else nowhere.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, pastCalm, screen } from './helpers';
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
  };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tid = (page: Page, id: string) => page.getByTestId(id);
const SHOTS = process.env.FEEL27_SHOTS;

async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** A fresh save past the tutorial, into the Reedwater's first battle, on the player's turn. */
async function firstBattle(page: Page): Promise<void> {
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
}

/** Clear the shore: one legal move then ends the battle as won. Playback is left to run. */
async function win(page: Page): Promise<void> {
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
}

async function toReward(page: Page): Promise<void> {
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
}

test('a win: the gold ribbon, then a reward whose stars fill the unlock meter and a road to the boss', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await firstBattle(page);
  await win(page);
  const ribbon = page.locator('.sw-ribbon[data-tone="win"]');
  await expect(ribbon).toBeVisible({ timeout: 15_000 });
  await expect(ribbon).toHaveText(copy('juice.townSafe'));
  await snap(page, 'e2e-ribbon-390x844');
  await toReward(page);

  // The unlock line and its meter agree: 6 stars to the first unlock, lit = the record's stars,
  // and on a fresh save every lit pip was earned just now. polish31 reworded the line to
  // "{n} ★ to unlock {name}", where n is the stars still to earn (the unlit pips).
  const line = tid(page, 'run-unlock-next');
  await expect(line).toHaveText(copyPattern('flow.reward.unlockNext', {}, { anchor: true }));
  const left = Number(/(\d+)/.exec((await line.textContent()) ?? '')?.[1]);
  const got = 6 - left;
  expect(got).toBeGreaterThanOrEqual(1);
  expect(got).toBeLessThanOrEqual(3);
  const meter = tid(page, 'run-unlock-pips');
  await expect(meter).toBeVisible();
  await expect(meter).toHaveAttribute('data-lit', String(got));
  await expect(meter).toHaveAttribute('data-fresh', String(got));
  await expect(meter.locator('.sw-run__upip')).toHaveCount(6);
  await expect(meter.locator('.sw-run__upip[data-on]')).toHaveCount(got);

  // The road: this battle won, the next one up, the boss last; two battles to go before it.
  const road = tid(page, 'run-road');
  await expect(road).toBeVisible();
  await expect(road).toHaveAttribute('data-to-boss', '2');
  const stops = road.locator('.sw-run__stop');
  await expect(stops).toHaveCount(4);
  await expect(stops.nth(0)).toHaveAttribute('data-state', 'won');
  await expect(stops.nth(1)).toHaveAttribute('data-state', 'next');
  await expect(stops.nth(3)).toHaveAttribute('data-boss', '');
  await expect(tid(page, 'run-road-line')).toHaveText(
    copy('flow.road.toBoss', { n: 2, boss: copy('words.bossName.dredger') }),
  );
  // Nothing on the card is cut off or under the button.
  const box = await road.boundingBox();
  const btn = await tid(page, 'run-continue').boundingBox();
  expect(box && btn && box.y + box.height <= btn.y + 1).toBe(true);
  await snap(page, 'e2e-reward-390x844');

  // On to battle 2: the road was a promise the button keeps.
  await tid(page, 'run-continue').click();
  await expect(screen(page, 'battle')).toBeAttached({ timeout: 20_000 });
});

test('reduced motion: the same ribbon and reward, with nothing animated', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await firstBattle(page);
  await win(page);
  const ribbon = page.locator('.sw-ribbon[data-tone="win"]');
  await expect(ribbon).toBeVisible({ timeout: 15_000 });
  await expect(ribbon).toHaveText(copy('juice.townSafe'));
  await toReward(page);
  const meter = tid(page, 'run-unlock-pips');
  await expect(meter).toBeVisible();
  const fresh = meter.locator('.sw-run__upip[data-fresh]').first();
  await expect(fresh).toHaveCSS('animation-name', 'none');
  await expect(tid(page, 'run-road').locator('.sw-run__stop[data-state="next"]')).toHaveCSS(
    'animation-name',
    'none',
  );
  await snap(page, 'e2e-reward-reduced-390x844');
});
