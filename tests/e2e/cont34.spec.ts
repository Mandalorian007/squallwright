/**
 * cont34 (panel23i-b #2): the title's Continue opens exactly the run battle its label names.
 *
 * The panel's path: a first run (Millrace is battle 1), battle 2 begun, back to the title, Battles,
 * replay Millrace and win, Back. Back opens the Battles list over the title, and Continue's centre
 * lies under the list's top row (Millrace): a tap aimed at Continue through the list replayed
 * Millrace, which is what the panel saw. The title is now inert under the list, and Continue,
 * once the list is closed, lands on battle 2 with its map and turn. Also: the Daily Squall and a
 * replay quit mid-battle leave Continue on battle 2, and a reload keeps it there. 390x844, touch.
 *
 * Wins use the dev probe: once the board is in play the test clears the shore on the live state
 * and plays one legal move, so the rules end the battle as won and every real end path runs.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, pastCalm, screen, shot } from './helpers';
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

/** A touch tap at the centre of `id`'s box, as a player (or the panel's driver) taps it. */
async function tapAt(page: Page, id: string): Promise<void> {
  const b = await tid(page, id).boundingBox();
  if (!b) throw new Error(`${id}: no box`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

/** The board in play (turn 1's calm past), any playback skipped. */
async function inPlay(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (!b) return false;
      if (b.busy()) {
        b.skip();
        return false;
      }
      return b.state().battle?.phase === 'player' && b.legal().some((a) => a.type === 'move');
    },
    undefined,
    { timeout: 60_000, polling: 100 },
  );
  await pastCalm(page);
}

/** Play the battle on screen to a win. Returns its map. */
async function winBattle(page: Page): Promise<string> {
  await inPlay(page);
  const mapId = await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
    return s.mapId;
  });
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

/** Pause, then Back to title. */
async function quitToTitle(page: Page): Promise<void> {
  await page.getByRole('button', { name: copy('hud.pause.label') }).click();
  await page.getByRole('button', { name: copy('hud.backToTitle') }).click();
  await expect(screen(page, 'title')).toBeAttached();
}

interface Place {
  mapId: string;
  turn: number;
  battleIndex: number | null;
}

const words = async (page: Page) =>
  (await tid(page, 'continue').innerText()).replace(/\s+/g, ' ').trim();

/** A fresh player's first run, battle 1 won, battle 2 begun, then Back to title. */
async function runAtBattle2(page: Page): Promise<{ b1: string; at: Place; label: string }> {
  await boot(page, DEV_URL);
  await page.evaluate(() => localStorage.clear());
  await boot(page, DEV_URL);
  // A first-timer's run opens on the battle built to teach (Millrace), as the panel's did.
  await tid(page, 'start').click();
  await expect(screen(page, 'battle')).toBeAttached();
  const b1 = await winBattle(page);
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
  await tid(page, 'run-continue').click();
  await expect(screen(page, 'battle')).toBeAttached({ timeout: 20_000 });
  await inPlay(page);
  const at = await page.evaluate(() => {
    const s = (window as unknown as Win).__sw.battle!.state();
    return { mapId: s.battle!.mapId, turn: s.battle!.turn, battleIndex: s.run!.battleIndex };
  });
  expect(at.battleIndex).toBe(1);
  expect(at.mapId).not.toBe(b1);
  await quitToTitle(page);
  const label = await words(page);
  expect(label).toContain(copy('runView.battleLabel', { n: 2, of: 4 }));
  return { b1, at, label };
}

/** Continue (a real tap), then the battle on screen is the run's battle `at`, not a replay. */
async function continueLandsOn(page: Page, at: Place, label: string): Promise<void> {
  await expect(tid(page, 'continue')).toBeVisible();
  expect(await words(page)).toBe(label);
  // Nothing covers it: the tap lands on Continue itself.
  expect(
    await page.evaluate(() => {
      const c = document.querySelector<HTMLElement>('[data-testid="continue"]')!;
      const r = c.getBoundingClientRect();
      return c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }),
  ).toBe(true);
  await tapAt(page, 'continue');
  await expect(screen(page, 'battle')).toBeAttached({ timeout: 20_000 });
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle?.state() != null);
  const now = await page.evaluate(() => {
    const s = (window as unknown as Win).__sw.battle!.state();
    return {
      mapId: s.battle!.mapId,
      turn: s.battle!.turn,
      battleIndex: s.run?.battleIndex ?? null,
    };
  });
  expect(now).toEqual(at);
  // A run battle: no replay card's Replay / Back anywhere.
  await expect(tid(page, 'replay-again')).toHaveCount(0);
}

test("the panel's path: replay Millrace mid-run, win, Back, Continue opens battle 2", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { b1, at, label } = await runAtBattle2(page);
  expect(b1).toBe('millrace');

  await tid(page, 'battles').click();
  await tid(page, `battle-${b1}`).click();
  await expect(screen(page, 'battle')).toBeAttached();
  await winBattle(page);
  await expect(tid(page, 'replay-back')).toBeVisible({ timeout: 20_000 });
  await tid(page, 'replay-back').click();
  await expect(screen(page, 'title')).toBeAttached();

  // Back lands on the Battles list over the title; the title underneath is inert, so its
  // Continue can't be read, focused or tapped through the list.
  await expect(tid(page, 'battle-list')).toBeVisible();
  await expect(tid(page, 'title')).toHaveAttribute('inert', '');
  // (Playwright's role engine ignores inert, so check it the way a player meets it: the
  // covered Continue takes no focus.)
  const focusable = await tid(page, 'continue').evaluate((el) => {
    (el as HTMLElement).focus();
    return document.activeElement === el;
  });
  expect(focusable).toBe(false);
  await shot(page, 'cont34/list-over-title-390x844');
  await tapAt(page, 'battle-list-done');
  await expect(tid(page, 'battle-list')).toHaveCount(0);
  await expect(tid(page, 'title')).not.toHaveAttribute('inert', '');
  await shot(page, 'cont34/title-after-replay-390x844');
  await continueLandsOn(page, at, label);

  // A reload: the saved run resumes at the same battle and turn.
  await boot(page, DEV_URL);
  await continueLandsOn(page, at, label);
});

test('the Daily Squall and a replay quit mid-battle leave Continue on battle 2', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { b1, at, label } = await runAtBattle2(page);

  // A replay quit mid-battle: Back to the list, Done, Continue still names battle 2.
  await tid(page, 'battles').click();
  await tid(page, `battle-${b1}`).click();
  await expect(screen(page, 'battle')).toBeAttached();
  await inPlay(page);
  await quitToTitle(page);
  await expect(tid(page, 'battle-list')).toBeVisible();
  await tapAt(page, 'battle-list-done');
  expect(await words(page)).toBe(label);

  // The daily, won, then its card's Continue back to the title.
  await tid(page, 'daily').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await winBattle(page);
  await expect(tid(page, 'daily-card')).toBeVisible({ timeout: 30_000 });
  await page
    .locator('.sw-result')
    .getByRole('button', { name: copy('words.go.continue') })
    .click();
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'daily')).toHaveAttribute('data-played', 'true');
  await continueLandsOn(page, at, label);
});
