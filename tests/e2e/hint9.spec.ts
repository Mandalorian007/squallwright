/**
 * hint9 (critic8 P0): on Daily #7 (2026-12-21, Needles, Gust on stripes) the old Hint walked
 * Wren onto a wind stripe beside a chasm and then said "Every house is safe. Tap End turn."; End
 * turn slid Wren in. Now, with the same turn played by hand, before End turn:
 *
 *   - the board marks Wren's tile with the red skull "FALLS!" chip (ally8's vocabulary);
 *   - End turn turns threat red and its subtitle says "Wren will fall!";
 *   - the Hint says "Wren will fall! Tap Undo or Restart turn …", never "safe";
 *   - End turn is never one tap: the first arms it, the turn does not end.
 * And from the turn's start, the Hint's own steps never leave a hero to fall.
 *
 * regions2 grew the Gale Cliffs pool, so 2026-12-21 no longer deals Needles. The spec pins
 * 2027-09-28 (Daily #288) instead: the same map (Needles), the same first card (Gust, row 4,
 * west), the same deployed squad and the same opening spawns as the old Daily #7. Only the
 * loadout differs (arc + splinter, not crosswind + hoarfrost), which this turn doesn't use. If
 * the pools change again, find a new date the same way: a Daily on Needles with that first card.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/hint9/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  cameraStill,
  copy,
  copyPattern,
  DEV_URL,
  frames,
  heroName,
  shot,
  tapTile,
} from './helpers';

interface Probe {
  state(): GameState;
  busy(): boolean;
  dispatch(a: Action): void;
  skip(): void;
  selection(): { armed: Action | null };
  hinted(): Action | null;
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function act(page: Page, a: Action): Promise<void> {
  await page.evaluate((x) => (window as unknown as Win).__sw.battle!.dispatch(x), a);
  await page.evaluate(() => (window as unknown as Win).__sw.battle!.skip());
  await idle(page);
}

/** Close any intro card (the weather card opens at turn start) so the HUD takes taps. */
async function closeIntro(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const card = page.locator('.sw-intro button').first();
    if (!(await card.isVisible().catch(() => false))) return;
    await card.tap();
    await frames(page);
  }
}

/** The squall number of the pinned date (Daily #1 is 2026-12-15). */
const DAILY_NO = 288;

async function openDaily7(page: Page): Promise<void> {
  // The Daily is drawn from the date: pin the one that replays the old Daily #7's board (see the
  // header; timers keep running).
  await page.clock.setFixedTime(new Date('2027-09-28T12:00:00Z'));
  await boot(page, DEV_URL);
  const daily = page.getByTestId('daily');
  await expect(daily).toHaveText(`${copy('daily.title')} #${DAILY_NO}`);
  await daily.tap();
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  await cameraStill(page);
  await animationsDone(page);
  await closeIntro(page);
  await idle(page);
}

const WREN_FALLS = copy('hint.doom.fall', { who: heroName('wren') });

const phase = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle?.phase);
const wren = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Win).__sw.battle!.state().battle?.units.find((u) => u.id === 'wren'),
  );

test.describe('hint9: a hero the weather will take is forecast (390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Wren on the stripe by the chasm: board, End turn and Hint all warn', async ({ page }) => {
    test.setTimeout(120_000);
    await openDaily7(page);
    // calm16 (R-10.1b): Daily #7's wind now blows on the calm opening turn, before any Drowned
    // are up. Wren walks onto the stripe by the chasm (a touch move lands at once; Undo takes it
    // back): the calm turn must still warn, and Ready must not end it in one tap.
    await page.getByRole('button', { name: new RegExp(`^${heroName('wren')},`) }).tap();
    await frames(page);
    await tapTile(page, [2, 4]);
    await idle(page);
    expect(await wren(page)).toMatchObject({ x: 2, y: 4 });
    // Osric and Hesper step aside, out of reach of a rescue (else the Hint points at Osric's
    // Gust, which would save her), as the old turn spent them.
    await act(page, { type: 'move', unit: 'osric', x: 0, y: 3 });
    // integrate17: stars18 moved Needles' deploy tiles; Hesper starts far east now.
    await act(page, { type: 'move', unit: 'hesper', x: 7, y: 7 });
    await closeIntro(page);
    expect(await phase(page)).toBe('player');

    // The board: one red skull chip, FALLS!, on Wren.
    const chip = page.locator('.sw-bdg--down:visible');
    await expect(chip).toHaveCount(1);
    await expect(chip).toHaveText('FALLS!'); // literal: downWord() in ui/outcome.ts (ui/ is outside e2e's typecheck)
    await expect(chip).toBeVisible();

    // End turn: threat red, "Wren will fall!".
    const end = page.locator('.sw-end__btn');
    await expect(end).toHaveAttribute('data-doom', '');
    await expect(end).toHaveClass(/sw-hb--warn/);
    await expect(page.locator('.sw-end__sub')).toHaveText(WREN_FALLS);
    await shot(page, 'hint9/01-doomed-before-end');

    // The Hint: never "safe".
    await page.locator('.sw-ctl__hint').tap();
    await frames(page);
    const read = page.locator('.sw-read');
    await expect(read).toContainText(WREN_FALLS);
    await expect(read).not.toContainText(copy('hint.safe'));
    await expect(read).not.toContainText(copy('readout.housesSafe'));
    await expect(page.locator('.sw-read__part[data-tone="bad"]').first()).toContainText(WREN_FALLS);
    await shot(page, 'hint9/02-hint-warns');

    // End turn: the first tap arms (no turn ends), still warning.
    await end.tap();
    await frames(page);
    await expect(end).toContainText(copy('hud.end.ask'));
    expect(await phase(page)).toBe('player');
    expect((await wren(page))?.hp).toBeGreaterThan(0);
    await expect(page.locator('.sw-end__sub')).toHaveText(WREN_FALLS);
    await shot(page, 'hint9/03-end-armed');
    await expect(page.locator('.sw-bdg--down:visible')).toHaveCount(1);
  });

  test("following the Hint's steps never leaves a hero to fall", async ({ page }) => {
    test.setTimeout(120_000);
    await openDaily7(page);
    for (let i = 0; i < 8; i++) {
      // kit11: the Hint can spend all three heroes; with nothing left to do its button stands down.
      const hint = page.locator('.sw-ctl__hint');
      if (!(await hint.isVisible()) || !(await hint.isEnabled())) break;
      // flow15: the Hint teaches (hero, then where) and never arms: read what it points at.
      await hint.tap();
      await frames(page);
      await hint.tap();
      await frames(page);
      const armed = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
      if (!armed) break;
      await act(page, armed);
      await closeIntro(page);
    }
    await expect(page.locator('.sw-bdg--down:visible')).toHaveCount(0);
    await expect(page.locator('.sw-end__btn')).not.toHaveAttribute('data-doom', '');
    await expect(page.locator('.sw-read')).not.toContainText(copyPattern('hint.doom.fall'));
    await shot(page, 'hint9/04-hinted-turn-safe');
  });
});
