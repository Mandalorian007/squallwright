/**
 * camera17 (panel16 itb #6, "taps get eaten"): a tap made while the player's own action still
 * plays out (a move, a cast) is held and lands when the playback settles. The portraits and End
 * turn used to be dead for that half second, and board taps were refused, so the first tap after
 * a move or a confirm did nothing.
 *
 * Each test taps once, mid-playback, and asserts the result with no second tap (and that the tap
 * really fell inside the playback). D-030d: the board never moves, so the held point still names
 * the tile seen. Only the rest of a double tap is dropped: a tap within 250 ms and 30 px of the
 * one that started the playback, or End within 250 ms of a press on Confirm (its slot).
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityButton, boot, DEV_URL, frames, pastCalm, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  history(): { action: Action }[];
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };
type C = { x: number; y: number };

async function open(page: Page, seed: number): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=${seed}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await page.waitForFunction(
    () => (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
  );
  await frames(page);
  await page.waitForTimeout(400);
  // Every touch from here on notes whether the battle was still playing out when it landed: the
  // proof that a test's one tap really fell inside the playback (and was not just late).
  await page.evaluate(() => {
    const w = window as unknown as Win & { __busyAt: boolean[] };
    w.__busyAt = [];
    addEventListener('touchstart', () => w.__busyAt.push(w.__sw.battle?.busy() ?? false), {
      capture: true,
    });
  });
}

/** Whether the latest touch landed while the battle was busy. */
const lastTouchBusy = (page: Page) =>
  page.evaluate(() => (window as unknown as { __busyAt: boolean[] }).__busyAt.at(-1) ?? false);

const probe = <T>(page: Page, f: (p: Probe) => T): Promise<T> =>
  page.evaluate(`(${f.toString()})(window.__sw.battle)`) as Promise<T>;

const unitAt = (page: Page, id: string) =>
  page.evaluate((id) => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((v) => v.id === id)!;
    return p.screenOf(u.x, u.y);
  }, id);

/** The centre of an element, read before the action (a raw touch, so a disabled control is hit). */
async function centre(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const b = await page.locator(selector).boundingBox();
  expect(b).not.toBeNull();
  return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 };
}

const settled = (page: Page) =>
  page.waitForFunction(() => !(window as unknown as Win).__sw.battle!.busy());

/** Tap a wright on the board; the screen point of her farthest move tile (one tap: R-3). */
async function pickHero(page: Page, id: string): Promise<{ x: number; y: number }> {
  const h = await unitAt(page, id);
  await page.touchscreen.tap(h.x, h.y);
  await expect.poll(() => probe(page, (p) => p.selection().unit)).toBe(id);
  return page.evaluate((id) => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((v) => v.id === id)!;
    const moves = p.legal().filter((a) => a.type === 'move' && a.unit === id) as C[];
    const far = (m: C) => Math.abs(m.x - u.x) + Math.abs(m.y - u.y);
    const m = moves.reduce((a, b) => (far(b) > far(a) ? b : a));
    return p.screenOf(m.x, m.y);
  }, id);
}

/** One tap on `to` (the action), then one raw tap on `then` while it still plays out. */
async function tapDuring(
  page: Page,
  to: { x: number; y: number },
  then: { x: number; y: number },
): Promise<void> {
  await page.touchscreen.tap(to.x, to.y);
  // Right after the playback starts (a frame after the tap): a fast player's next tap.
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle!.busy(), undefined, {
    polling: 'raf',
  });
  await page.touchscreen.tap(then.x, then.y);
  // The regression proof: without it a late tap would pass on the old code too.
  expect(await lastTouchBusy(page)).toBe(true);
}

const moved = (page: Page) =>
  probe(page, (p) => p.history().filter((h) => h.action.type === 'move').length);

test.describe('one tap lands right after an action (camera17)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a portrait tapped during a move picks that hero once the move lands', async ({ page }) => {
    await open(page, 7);
    const to = await pickHero(page, 'wren');
    const card = await centre(page, '.sw-wcard[data-wright="osric"]');
    await tapDuring(page, to, card);
    await settled(page);
    await expect.poll(() => probe(page, (p) => p.selection().unit)).toBe('osric');
    expect(await moved(page)).toBe(1);
    await shot(page, 'taps17/portrait-after-move');
  });

  test('a hero tapped on the board during a move is picked once the move lands', async ({
    page,
  }) => {
    await open(page, 7);
    const to = await pickHero(page, 'wren');
    // D-030d: the board never moves, so where Hesper stands now is where she stands after.
    await tapDuring(page, to, await unitAt(page, 'hesper'));
    await settled(page);
    await expect.poll(() => probe(page, (p) => p.selection().unit)).toBe('hesper');
    expect(await moved(page)).toBe(1);
  });

  test('Ready tapped during a move ends the calm turn in one tap', async ({ page }) => {
    await open(page, 7);
    expect(await probe(page, (p) => p.state().battle!.calm === true)).toBe(true);
    const c0 = await probe(page, (p) => p.screenOf(0, 0));
    const to = await pickHero(page, 'wren');
    await tapDuring(page, to, await centre(page, '.sw-end__btn'));
    await expect
      .poll(() => probe(page, (p) => p.history().some((h) => h.action.type === 'endTurn')), {
        timeout: 5000,
      })
      .toBe(true);
    // D-030d: the frame stays put through the move, the enemy's turn and the next player turn.
    await page.waitForFunction(
      () => {
        const p = (window as unknown as Win).__sw.battle!;
        return !p.busy() && p.state().battle?.phase === 'player' && p.state().battle!.turn > 1;
      },
      undefined,
      { timeout: 20000 },
    );
    const c1 = await probe(page, (p) => p.screenOf(0, 0));
    expect(Math.abs(c1.x - c0.x)).toBeLessThanOrEqual(0.3);
    expect(Math.abs(c1.y - c0.y)).toBeLessThanOrEqual(0.3);
  });

  test('a double tap on a move tile is one move, never a second tap after it', async ({ page }) => {
    await open(page, 7);
    const to = await pickHero(page, 'wren');
    await page.touchscreen.tap(to.x, to.y);
    await page.touchscreen.tap(to.x, to.y);
    await settled(page);
    await page.waitForTimeout(200);
    expect(await moved(page)).toBe(1);
    // The second tap was dropped, not replayed onto the tile she now stands on.
    expect(await probe(page, (p) => p.history().length)).toBe(1);
  });

  test('a portrait tapped during a confirmed ability picks that hero once it lands', async ({
    page,
  }) => {
    await open(page, 7);
    await pastCalm(page);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      (window as unknown as { __busyAt: boolean[] }).__busyAt = [];
    });
    // Any wright with an ability target from where she stands: aim it, then confirm it.
    const act = await page.evaluate(() => {
      const p = (window as unknown as Win).__sw.battle!;
      const b = p.state().battle!;
      // One aimed at a Drowned, so the confirm has something to play out.
      return p
        .legal()
        .find(
          (a) =>
            a.type === 'ability' &&
            b.units.some((u) => u.side === 'drowned' && u.hp > 0 && u.x === a.x && u.y === a.y),
        ) as { unit: string; ability: string; x: number; y: number } | undefined;
    });
    test.skip(!act, 'no ability target on this turn');
    const h = await unitAt(page, act!.unit);
    await page.touchscreen.tap(h.x, h.y);
    await expect.poll(() => probe(page, (p) => p.selection().unit)).toBe(act!.unit);
    // Aim with its button, tap the target (arms it), tap it again (confirms: R-3).
    const name = act!.ability.charAt(0).toUpperCase() + act!.ability.slice(1);
    await abilityButton(page, name).first().tap();
    const tile = await page.evaluate(
      ([x, y]) => (window as unknown as Win).__sw.battle!.screenOf(x!, y!),
      [act!.x, act!.y],
    );
    await page.touchscreen.tap(tile.x, tile.y);
    await expect.poll(() => probe(page, (p) => p.selection().armed?.type ?? null)).toBe('ability');
    const other = await page.evaluate((id) => {
      const p = (window as unknown as Win).__sw.battle!;
      return p.state().battle!.units.find((u) => u.side === 'wright' && u.id !== id && u.hp > 0)
        ?.id;
    }, act!.unit);
    const card = await centre(page, `.sw-wcard[data-wright="${other}"]`);
    await tapDuring(page, tile, card);
    await settled(page);
    await expect.poll(() => probe(page, (p) => p.selection().unit)).toBe(other);
  });
});
