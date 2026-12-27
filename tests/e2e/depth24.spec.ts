/**
 * depth24 (D-087): the bonus goal. A real run's first battle, won through the dev probe with its
 * bonus goal met: the HUD chip turns to done (✓), the reward says the bonus star on its own line
 * and how far the stars are from the next unlock. 390x844.
 *
 * Screenshots go to DEPTH24_SHOTS when set (the lane's before/after set), else nowhere.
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
    run: { state(): GameState } | null;
  };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tid = (page: Page, id: string) => page.getByTestId(id);
const SHOTS = process.env.DEPTH24_SHOTS;

async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('a met bonus goal: the chip ticks, the reward says the bonus star and the next unlock', async ({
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
  // The battle has a bonus goal, and the chip shows it still in reach.
  const chip = tid(page, 'bonus-chip');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute('data-state', 'pending');
  await snap(page, 'e2e-chip-pending-390x844');

  // Meet the goal and clear the shore; one legal move ends the battle as won.
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    if (s.bonus) s.bonus = { ...s.bonus, done: true };
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
  await expect(chip).toHaveAttribute('data-state', 'done');
  await snap(page, 'e2e-chip-done-390x844');
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      return b?.state().battle?.phase === 'won';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
  const bonus = tid(page, 'run-bonus');
  await expect(bonus).toBeVisible();
  await expect(bonus).toHaveAttribute('data-met', '');
  await expect(bonus).toContainText('★');
  await expect(tid(page, 'run-unlock-next')).toContainText('★');
  await snap(page, 'e2e-reward-390x844');
});
