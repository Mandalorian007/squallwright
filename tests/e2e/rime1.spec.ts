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
import { boot, DEV_URL, frames, shot } from './helpers';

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

const rime = (page: Page) => page.locator('button.sw-abtn', { hasText: 'Rime' });
const endTurn = (page: Page) => page.locator('button.sw-end__btn');
const card = (page: Page, name: string) => page.locator('.sw-wcard', { hasText: name });

/** Every visible word of the HUD (buttons, help line, hints). */
const hudText = (page: Page) => page.locator('body').innerText();

test.describe('rime1: why nothing, Tap not Click, one-tap End turn (844×390)', () => {
  test.use(PHONE);

  test('Rime with only friends in reach says so; touch copy never says Click', async ({ page }) => {
    await boot(page, `${DEV_URL}?scene=battle&situation=1`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    await card(page, 'Hesper').tap();
    await frames(page);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Win).__sw.battle!.selection().unit))
      .toBe('hesper');
    await expect(rime(page)).toContainText('No Drowned in reach — move, or use it here');
    await expect(rime(page)).toBeEnabled();
    expect(await hudText(page)).not.toMatch(/\bClick\b/);
    await shot(page, 'rime1/01-hesper-no-drowned');

    // Aimed anyway: still says why, every line of its reach is marked (screenshot), no Click.
    await rime(page).tap();
    await frames(page);
    await expect(rime(page)).toContainText('No Drowned in reach — move, or use it here');
    await expect(rime(page)).toContainText('Tap a marked tile');
    expect(await hudText(page)).not.toMatch(/\bClick\b/);
    await shot(page, 'rime1/02-rime-aimed-lane');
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
    await expect(endTurn(page)).not.toContainText('Confirm');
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
