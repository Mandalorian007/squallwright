/**
 * truth18 (panel 17: casual 24 "No effect" after tapping "Kills 1"; visual 96 chips on the board
 * edge; itb 34 "Kills 2" on Wren's head): a peek chip is a promise. Tapping it aims at the chip's
 * own target, the same as tapping that Drowned, whether or not the ability was picked first, and
 * the chip stands by the Drowned it is about.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, cameraStill, copy, DEV_URL, frames, pastCalm, shot, tapTile } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

async function open(page: Page, seed: number): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=${seed}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(
    () => (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
  );
  await pastCalm(page);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
  await cameraStill(page);
}

const sel = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle!.selection());

async function pick(page: Page, id: string): Promise<boolean> {
  const at = await page.evaluate((id) => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((v) => v.id === id && v.hp > 0);
    return u && !u.acted ? ([u.x, u.y] as const) : null;
  }, id);
  if (!at) return false;
  await tapTile(page, at);
  await expect.poll(async () => (await sel(page)).unit).toBe(id);
  // animationsDone never settles here (the peek chips keep restarting theirs): wait on the camera.
  await cameraStill(page);
  return true;
}

interface Chip {
  aim: string;
  x: number;
  y: number;
}

/** The chips showing now: what each aims at and its centre on screen. */
async function chips(page: Page): Promise<Chip[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-peek[data-on="true"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { aim: el.dataset.aim ?? '', x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }),
  );
}

/** The chip's aim, as an action key, and the screen point of the Drowned nearest its tile. */
async function check(page: Page, c: Chip): Promise<void> {
  const [ability, xy] = c.aim.split('@');
  const [x, y] = xy!.split(',').map(Number);
  // The chip sits by a Drowned (within a tile and a half of one), never on another unit only.
  const near = await page.evaluate(
    ({ cx, cy }) => {
      const p = (window as unknown as Win).__sw.battle!;
      const a = p.screenOf(0, 0);
      const b = p.screenOf(1, 0);
      const tile = Math.hypot(b.x - a.x, b.y - a.y);
      let best = Number.POSITIVE_INFINITY;
      for (const u of p.state().battle!.units) {
        if (u.side !== 'drowned' || u.hp <= 0) continue;
        const s = p.screenOf(u.x + (u.size - 1) / 2, u.y + (u.size - 1) / 2);
        best = Math.min(best, Math.hypot(s.x - cx, s.y - cy));
      }
      return best / tile;
    },
    { cx: c.x, cy: c.y },
  );
  expect(near, `${c.aim} chip far from any Drowned`).toBeLessThan(1.6);
  await page.touchscreen.tap(c.x, c.y);
  await expect
    .poll(async () => {
      const a = (await sel(page)).armed;
      return a && a.type === 'ability' ? `${a.ability}@${a.x},${a.y}` : null;
    })
    .toBe(`${ability}@${x},${y}`);
  await expect(page.locator('.sw-read')).not.toContainText(copy('outcome.noEffect'));
}

test.describe('peek chips aim where they say (truth18)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a chip tap arms its own target, hero picked or ability picked first', async ({ page }) => {
    let tapped = 0;
    let picked = 0;
    for (const seed of [3, 7, 11, 19, 23, 42]) {
      await open(page, seed);
      for (const hero of ['wren', 'osric', 'hesper']) {
        if (!(await pick(page, hero))) continue;
        const cs = await chips(page);
        if (cs.length === 0) continue;
        await check(page, cs[0]!);
        if (tapped === 0) await shot(page, 'truth18/chip-armed');
        tapped++;
        // Again with the ability picked first (casual 24: the tap landed on the tile under it).
        await open(page, seed);
        await pick(page, hero);
        const btn = page.locator(
          'button.sw-abtn:visible, .tc-region[data-region="cardLane"] > button.sw-kit:visible',
        );
        if ((await btn.count()) > 0) {
          await btn.first().tap();
          await frames(page);
          await cameraStill(page);
          const after = (await sel(page)).ability;
          const cs2 = await chips(page);
          if (after && cs2.length > 0) {
            await check(page, cs2[0]!);
            picked++;
          }
        }
        await open(page, seed);
      }
      if (tapped >= 3 && picked >= 1) break;
    }
    expect(tapped).toBeGreaterThan(0);
    expect(picked).toBeGreaterThan(0);
  });
});
