/**
 * rime1 (launch wave 1), by touch on a phone: Hesper's Rime in situation 1 reaches only friends
 * and water, so its button says why ("No Drowned in reach — move, or use it here") instead of letting a
 * new player stall; a finger never reads "Click"; and once no wright can act, End turn ends the
 * turn in one tap (no Confirm).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/rime1/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityButton, abilityName, boot, copy, DEV_URL, frames, heroName, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  dispatch(a: Action): unknown;
  history(): { action: Action }[];
  screenOf(x: number, y: number): { x: number; y: number };
  selection(): { unit: string | null; ability: string | null };
}
type Win = { __sw: { battle: Probe | null } };

const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

const rime = (page: Page) => abilityButton(page, abilityName('rime'));
const endTurn = (page: Page) => page.locator('button.sw-end__btn');
const card = (page: Page, name: string) => page.locator('.sw-wcard', { hasText: name });

/** Every visible word of the HUD (buttons, help line, hints). */
const hudText = (page: Page) => page.locator('body').innerText();

test.describe('rime1: why nothing, Tap not Click, one-tap End turn (844×390)', () => {
  test.use(PHONE);

  test('Rime can shield a friend in line; touch copy never says Click', async ({ page }) => {
    await boot(page, `${DEV_URL}?scene=battle&situation=1`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    await card(page, heroName('hesper')).tap();
    await frames(page);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Win).__sw.battle!.selection().unit))
      .toBe('hesper');
    // kit17: Rime freezes the first unit in line, a friend too (the ice shields them), so a
    // friend in line is a target and the button arms.
    const friend = await page.evaluate(() =>
      (window as unknown as Win).__sw
        .battle!.legal()
        .some((a) => a.type === 'ability' && a.ability === 'rime'),
    );
    if (friend) await expect(rime(page)).toBeEnabled();
    else await expect(rime(page)).toBeDisabled();
    expect(await hudText(page)).not.toMatch(/\bClick\b/); // literal: the click word is filled by code, not the copy table
    await shot(page, 'rime1/01-hesper-no-drowned');
  });

  test('once no wright can act, End turn ends the turn in one tap', async ({ page }) => {
    await boot(page, `${DEV_URL}?scene=battle&situation=1`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    // Spend every wright without winning: each uses an ability that leaves a Drowned standing.
    for (let n = 0; n < 12; n++) {
      const more = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const L = p.legal();
        const live = L.filter((a) => a.type === 'ability' || a.type === 'move');
        if (live.length === 0) return false;
        const b = p.state().battle!;
        // Wren's Bolt on an empty, dry tile: it touches no one (situation 1's foes stand).
        const dry = (a: Action) =>
          a.type === 'ability' &&
          !b.units.some((u) => u.x === a.x && u.y === a.y) &&
          b.tiles[a.y * b.width + a.x]?.kind !== 'water';
        const pick =
          live.find((a) => a.type === 'ability' && a.unit !== 'wren') ?? live.find(dry) ?? live[0]!;
        p.dispatch(pick);
        return true;
      });
      await idle(page);
      if (!more) break;
    }
    const left = await page.evaluate(() =>
      (window as unknown as Win).__sw
        .battle!.legal()
        .filter((a) => a.type === 'ability' || a.type === 'move'),
    );
    expect(left).toEqual([]);
    const phase = await page.evaluate(
      () => (window as unknown as Win).__sw.battle!.state().battle?.phase,
    );
    expect(phase).toBe('player');
    await shot(page, 'rime1/03-all-done');
    await endTurn(page).tap();
    await frames(page);
    await expect(endTurn(page)).not.toContainText(copy('hud.end.ask'));
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as unknown as Win).__sw
            .battle!.history()
            .some((h) => h.action.type === 'endTurn'),
        ),
      )
      .toBe(true);
  });
});
