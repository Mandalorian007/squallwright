/**
 * The board5 lane (docs/workstreams/board5.md): bigger tiles on phones.
 *
 *   - tile size at the four phone viewports on the real 8×8 battle (printed for the log), with
 *     a floor per viewport;
 *   - no HUD element lies over any tile, and every HUD button is at least 44 px and on screen;
 *   - with a wright picked and an ability armed, every lit tile is on screen and clear of the
 *     HUD;
 *   - D-030c: the framing is fixed for the player turn: picking a wright, Move or an ability
 *     never re-zooms the board, and in landscape never pans it either (no tile slides under the
 *     finger before the confirm).
 *   - D-030c-2, back in board3 (D-032 refine3): in phone portrait the land runs past the screen's
 *     sides until tiles are 56 px across, the two side corner tiles' centres at most 16 px past
 *     the edges. There a tile's sample left or right of its centre may be past the screen's
 *     side, and so may those two corner centres; nothing may be under the HUD. A pick pans the
 *     board sideways only as far as it takes to show her moves and targets.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/board5/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  screenOf(x: number, y: number): { x: number; y: number };
  zoom(): number;
}
type Win = { __sw: { battle: Probe | null } };

async function openBattle(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
  await page.waitForTimeout(500);
}

/** Wait until the camera has stopped moving. */
async function still(page: Page): Promise<void> {
  let last = { x: Number.NaN, y: Number.NaN };
  let n = 0;
  for (let i = 0; i < 60 && n < 3; i++) {
    const p = await page.evaluate(() => (window as unknown as Win).__sw.battle!.screenOf(0, 0));
    n = Math.abs(p.x - last.x) < 0.2 && Math.abs(p.y - last.y) < 0.2 ? n + 1 : 0;
    last = p;
    // Real frames between samples, so a render loop stalled under load is not "still".
    await frames(page);
    await page.waitForTimeout(40);
  }
}

/** Tile size, and every tile sample point that is off screen or under the HUD. */
function measure(page: Page, tiles: readonly { x: number; y: number }[] | null, spread: number) {
  return page.evaluate(
    ([list, k, crop]) => {
      const p = (window as unknown as Win).__sw.battle!;
      const b = p.state().battle!;
      const a = p.screenOf(0, 0);
      const n = p.screenOf(1, 0);
      const tw = 2 * Math.abs(n.x - a.x);
      const th = 2 * Math.abs(n.y - a.y);
      const all: { x: number; y: number }[] = [];
      if (list) all.push(...list);
      else for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) all.push({ x, y });
      const bad: string[] = [];
      for (const t of all) {
        const c = p.screenOf(t.x, t.y);
        const pts = [
          [0, 0],
          [-k * tw, 0],
          [k * tw, 0],
          [0, -k * th],
          [0, k * th],
        ];
        for (const [dx, dy] of pts) {
          const x = c.x + dx!;
          const y = c.y + dy!;
          if (x < -0.5 || x > innerWidth + 0.5 || y < 0 || y > innerHeight) {
            // Portrait crop (D-030c-2): a side sample past the screen's side, centre on screen,
            // or a side corner tile (the diamond's left and right tips) up to 16 px past it.
            const sideOnly = dx !== 0 && y >= 0 && y <= innerHeight;
            const tip =
              ((t.x === 0 && t.y === b.height - 1) || (t.x === b.width - 1 && t.y === 0)) &&
              x > -16.5 &&
              x < innerWidth + 16.5;
            if (crop && (sideOnly || tip)) continue;
            bad.push(`${t.x},${t.y} off screen`);
            break;
          }
          const el = document.elementFromPoint(x, y);
          const hud = el?.closest('.sw-hud, .sw-float');
          if (hud) {
            bad.push(`${t.x},${t.y} under ${hud.className}`);
            break;
          }
        }
      }
      return { tw, th, bad, w: b.width, h: b.height, zoom: p.zoom() };
    },
    // Board3: portrait crops again (56 px tiles); landscape never does.
    [tiles, spread, page.viewportSize()!.height > page.viewportSize()!.width] as const,
  );
}

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390, minW: 71, minH: 35.5 },
  { name: '667x375', width: 667, height: 375, minW: 55, minH: 38.5 },
  { name: '932x430', width: 932, height: 430, minW: 79, minH: 39.5 },
  // Portrait (board3, D-032 refine3): 56 px tiles across (47 before), the side tips cropped and
  // the action panned into view on a pick.
  // Frame4 (D-032 refine4 #6): 56 px only where the map's houses, spawn zone and deploy tiles
  // fit across at that size; else the largest tile that fits them, never under 50 px.
  { name: '390x844', width: 390, height: 844, minW: 49.5, minH: 46 },
  { name: '360x780', width: 360, height: 780, minW: 49.5, minH: 46 },
  { name: '430x932', width: 430, height: 932, minW: 49.5, minH: 46 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`phone ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('the 8×8 board is as large as the screen allows and the HUD covers no tile', async ({
      page,
    }) => {
      await openBattle(page, 'seed=7');
      const m = await measure(page, null, 0.4);
      console.log(
        `[board5] ${vp.name}: tile ${m.tw.toFixed(1)} x ${m.th.toFixed(1)} px (board ${m.w}x${m.h})`,
      );
      expect(m.w).toBe(8);
      expect(m.bad).toEqual([]);
      expect(m.tw).toBeGreaterThanOrEqual(vp.minW);
      expect(m.th).toBeGreaterThanOrEqual(vp.minH);

      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.sw-hud button')]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ r: el.getBoundingClientRect(), c: el.className }))
          .filter(
            ({ r }) =>
              Math.min(r.width, r.height) < 43.5 ||
              r.left < -0.5 ||
              r.top < -0.5 ||
              r.right > innerWidth + 0.5 ||
              r.bottom > innerHeight + 0.5,
          )
          .map(
            ({ r, c }) =>
              `${c} ${r.width.toFixed(1)}x${r.height.toFixed(1)} at ${r.left.toFixed(0)},${r.top.toFixed(0)}`,
          ),
      );
      expect(small).toEqual([]);
      await shot(page, `board5/e2e-${vp.name}`);
    });

    test('a picked wright and an armed ability keep every lit tile in view', async ({ page }) => {
      await openBattle(page, 'situation=1');
      const base = await measure(page, null, 0.3);
      expect(base.bad).toEqual([]);

      // Wren stands on (2, 0).
      const at = await page.evaluate(() => (window as unknown as Win).__sw.battle!.screenOf(2, 0));
      await page.touchscreen.tap(at.x, at.y);
      await frames(page);
      await still(page);
      const moves = await page.evaluate(() =>
        (window as unknown as Win).__sw
          .battle!.legal()
          .filter((a) => a.type === 'move' && a.unit === 'wren')
          .map((a) => ({ x: (a as { x: number }).x, y: (a as { y: number }).y })),
      );
      expect(moves.length).toBeGreaterThan(0);
      const sel = await measure(page, [{ x: 2, y: 0 }, ...moves], 0);
      console.log(
        `[board5] ${vp.name}: selected zoom ${sel.zoom.toFixed(2)}, tile ${sel.tw.toFixed(1)}`,
      );
      expect(sel.bad).toEqual([]);
      await shot(page, `board5/e2e-${vp.name}-selected`);

      await page.locator('button.sw-abtn', { hasText: 'Bolt' }).tap();
      await frames(page);
      await still(page);
      const targets = await page.evaluate(() =>
        (window as unknown as Win).__sw
          .battle!.legal()
          .filter((a) => a.type === 'ability' && a.unit === 'wren' && a.ability === 'bolt')
          .map((a) => ({ x: (a as { x: number }).x, y: (a as { y: number }).y })),
      );
      expect(targets.length).toBeGreaterThan(0);
      const aim = await measure(page, [{ x: 2, y: 0 }, ...targets], 0);
      console.log(
        `[board5] ${vp.name}: aiming zoom ${aim.zoom.toFixed(2)}, tile ${aim.tw.toFixed(1)}`,
      );
      expect(aim.bad).toEqual([]);
      // Every command is still a thumb's size with the armed panel open.
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.sw-hud button')]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ r: el.getBoundingClientRect(), c: el.className }))
          .filter(
            ({ r }) =>
              Math.min(r.width, r.height) < 43.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5,
          )
          .map(({ r, c }) => `${c} ${r.width.toFixed(1)}x${r.height.toFixed(1)}`),
      );
      expect(small).toEqual([]);
      await shot(page, `board5/e2e-${vp.name}-aim`);
    });

    test('D-030c: picking a wright, Move and an ability never moves the board', async ({
      page,
    }) => {
      await openBattle(page, 'seed=7');
      // Already deployed (D-032): the first turn is up.
      await page.waitForFunction(
        () => (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
      );
      await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
      await frames(page);
      await still(page);
      // The four corner tiles' centres on screen, and the zoom: the whole framing.
      const frame = () =>
        page.evaluate(() => {
          const p = (window as unknown as Win).__sw.battle!;
          const out = [p.zoom()];
          for (const [x, y] of [
            [0, 0],
            [7, 0],
            [0, 7],
            [7, 7],
          ] as const) {
            const c = p.screenOf(x, y);
            out.push(Math.round(c.x * 10) / 10, Math.round(c.y * 10) / 10);
          }
          return out;
        });
      const f0 = await frame();
      expect(f0[0]).toBe(1);
      // Landscape: not a px of movement. Portrait (board3): the same zoom, and at most a sideways
      // slide of the whole board (no more than its 56 px crop overhangs the screen).
      const portrait = vp.height > vp.width;
      const same = (f: number[]): void => {
        if (!portrait) {
          expect(f).toEqual(f0);
          return;
        }
        expect(f[0]).toBe(f0[0]);
        const dx = f[1]! - f0[1]!;
        expect(Math.abs(dx)).toBeLessThanOrEqual(50);
        for (let i = 1; i < f.length; i += 2) {
          expect(Math.abs(f[i]! - f0[i]! - dx)).toBeLessThanOrEqual(0.3);
          expect(Math.abs(f[i + 1]! - f0[i + 1]!)).toBeLessThanOrEqual(6);
        }
      };
      const whole = await measure(page, null, 0.3);
      console.log(
        `[board5] ${vp.name}: 8×8 turn frame tile ${whole.tw.toFixed(1)} x ${whole.th.toFixed(1)}`,
      );
      // The whole board is on screen and clear of the HUD: never clipped.
      expect(whole.bad).toEqual([]);

      const wren = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const u = p.state().battle!.units.find((x) => x.id === 'wren')!;
        return { x: u.x, y: u.y, at: p.screenOf(u.x, u.y) };
      });
      // Sample over several frames each time: an easing camera would show up as drift.
      const settle = async (): Promise<void> => {
        for (let i = 0; i < 6; i++) {
          await frames(page);
          await page.waitForTimeout(40);
        }
      };
      await page.touchscreen.tap(wren.at.x, wren.at.y);
      await settle();
      same(await frame());
      // With the bottom strip's commands up, the board is still whole and clear of the HUD.
      expect((await measure(page, null, 0.3)).bad).toEqual([]);
      await shot(page, `board5/e2e-${vp.name}-8x8-selected`);

      await page.locator('button.sw-abtn', { hasText: 'Bolt' }).tap();
      await settle();
      same(await frame());
      expect((await measure(page, null, 0.3)).bad).toEqual([]);

      const move = page.locator('.sw-abil__move');
      if (await move.isVisible()) {
        await move.tap();
        await settle();
        same(await frame());
      }

      // Putting her down leaves it be too.
      await page.locator('.sw-abil__cancel').tap();
      await settle();
      same(await frame());
    });
  });
}
