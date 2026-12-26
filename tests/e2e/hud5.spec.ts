/**
 * hud5 (critic4): the inspect card never covers Move, the abilities, Confirm, Cancel, Undo or
 * Rewind turn; while a move or a target waits for Confirm, a tap on a Drowned opens no card and
 * the help line says why; with an ability aimed, a tap on another wright switches to her (input12;
 * it used to say "Cancel first"). Screenshots (git-ignored) go to docs/design/screens/local/hud5/.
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
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function begin(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=7`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  // D-032: no deploy, no Begin: the battle opens on the player's turn. calm16 (R-10.1b): its
  // first turn is the calm one, with no Drowned to inspect yet; play from turn 2.
  await pastCalm(page);
}

const battle = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle!);
const selection = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.selection());

/** Where a tile is on screen once the camera has stopped moving. */
async function tileAt(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  let last = { x: Number.NaN, y: Number.NaN };
  let still = 0;
  for (let i = 0; i < 60; i++) {
    const p = await page.evaluate(
      ([tx, ty]) => (window as unknown as Win).__sw.battle!.screenOf(tx!, ty!),
      [x, y],
    );
    still = Math.abs(p.x - last.x) < 0.25 && Math.abs(p.y - last.y) < 0.25 ? still + 1 : 0;
    if (still >= 2) return p;
    last = p;
    await frames(page);
    await page.waitForTimeout(40);
  }
  return last;
}

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await tileAt(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page);
}

/** The commit controls the card may never cover, as they show now. */
async function coveredControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const card = document.querySelector('.sw-insp') as HTMLElement | null;
    if (!card || card.offsetParent === null) return [];
    const c = card.getBoundingClientRect();
    const sel = '.sw-abil button, .sw-abtn, .sw-abil__move, .sw-abil__confirm, .sw-ctl button';
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((b) => b.offsetParent !== null)
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return (
          r.width > 0 &&
          c.left < r.right - 0.5 &&
          r.left < c.right - 0.5 &&
          c.top < r.bottom - 0.5 &&
          r.top < c.bottom - 0.5
        );
      })
      .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '?');
  });
}

const help = (page: Page) => page.locator('.sw-read');

const VIEWPORTS = [
  [844, 390],
  [667, 375],
  [390, 844],
] as const;

for (const [width, height] of VIEWPORTS) {
  test.describe(`hud5 at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('the inspect card never covers the commit controls', async ({ page }) => {
      await begin(page);
      const b = await battle(page);
      const drowned = b.units.filter((u) => u.side === 'drowned' && u.hp > 0);
      await page.getByRole('button', { name: /^Wren,/ }).tap();
      await idle(page);
      let cards = 0;
      for (const d of drowned) {
        await tapTile(page, d.x, d.y);
        // Her commands are up: Move in landscape, her ability card in the portrait dock (hud13).
        await expect(page.locator('.sw-abil__move:visible, .sw-kit:visible').first()).toBeVisible();
        if (await page.locator('.sw-insp').isVisible()) cards++;
        expect(await coveredControls(page), `card over controls (${d.id})`).toEqual([]);
      }
      expect(cards, 'at least one card opened').toBeGreaterThan(0);
      await shot(page, `hud5/e2e-${width}x${height}-inspect-with-commands`);

      // length12's spread start puts a Drowned in Bolt's reach, and a tap on a marked target aims
      // Bolt at it (clarity12). Step back to Wren alone (Cancel: target, then ability) first.
      for (let i = 0; i < 3; i++) {
        const s = await selection(page);
        if (!s.armed && !s.ability) break;
        await page.locator('.sw-abil__cancel').tap();
        await idle(page);
      }
      expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null, armed: null });

      // taps2: a move commits on one tap, so nothing waits for Confirm and the controls stay clear.
      const move = (await page.evaluate(() =>
        (window as unknown as Win).__sw
          .battle!.legal()
          .find((a) => a.type === 'move' && a.unit === 'wren'),
      )) as { x: number; y: number } | undefined;
      expect(move).toBeDefined();
      await tapTile(page, move!.x, move!.y);
      await idle(page);
      await expect(page.locator('.sw-abil__confirm')).toBeHidden();
      expect((await selection(page)).armed).toBeNull();
      expect(await coveredControls(page)).toEqual([]);
      await shot(page, `hud5/e2e-${width}x${height}-moved`);
    });

    test('aiming, a tap on another wright switches to her, the aim dropped (input12)', async ({
      page,
    }) => {
      await begin(page);
      // A wright, its ability and another wright that is not a target of it.
      const pick = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const s = p.state().battle!;
        const legal = p.legal();
        const wrights = s.units.filter((u) => u.side === 'wright' && u.hp > 0);
        for (const w of wrights) {
          const abilities = new Set(
            legal
              .filter((a) => a.type === 'ability' && a.unit === w.id)
              .map((a) => (a as { ability: string }).ability),
          );
          for (const ab of abilities) {
            const targets = legal.filter(
              (a) => a.type === 'ability' && a.unit === w.id && a.ability === ab,
            ) as { x: number; y: number }[];
            const other = wrights.find(
              (o) => o.id !== w.id && !targets.some((t) => t.x === o.x && t.y === o.y),
            );
            if (other) return { unit: w.id, ability: ab, other: other.id, x: other.x, y: other.y };
          }
        }
        return null;
      });
      expect(pick).not.toBeNull();
      const name = (id: string) => id[0]!.toUpperCase() + id.slice(1);
      await page.getByRole('button', { name: new RegExp(`^${name(pick!.unit)},`) }).tap();
      await idle(page);
      await abilityButton(page, name(pick!.ability)).tap();
      await frames(page);
      expect(await selection(page)).toMatchObject({ unit: pick!.unit, ability: pick!.ability });
      await tapTile(page, pick!.x, pick!.y);
      await frames(page);
      expect(await selection(page)).toMatchObject({ unit: pick!.other, armed: null });
      expect((await selection(page)).ability).not.toBe(pick!.ability);
      await shot(page, `hud5/e2e-${width}x${height}-aiming-other-wright`);
    });
  });
}
