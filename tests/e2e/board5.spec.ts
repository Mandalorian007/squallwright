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
 *   - Frame8: portrait crops the board's two side tips again (their centres stay on screen, so
 *     every tile is tappable) for bigger tiles and taller units; landscape shows every sample
 *     point of every tile. Nothing is ever under the HUD.
 *   - Frame9 (critic8 P1): the crop only ever cuts an empty tip. A house, unit, deploy tile or
 *     spawn on a tip stays whole on screen, at a tile at most a few px smaller.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/board5/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityButton, boot, DEV_URL, frames, pastCalm, shot } from './helpers';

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
function measure(
  page: Page,
  tiles: readonly { x: number; y: number }[] | null,
  spread: number,
  tipOff = 0.25,
) {
  return page.evaluate(
    ([list, k, off]) => {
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
            // Frame8: the portrait crop may cut a side tip tile's sides, never its centre.
            if (dx !== 0 && dy === 0 && innerHeight > innerWidth) continue;
            // polish14: an empty side tip's centre may sit up to 12 px off screen (crop keep -12),
            // so at least ~3/4 of the tile still shows and takes a tap. Its centre column (and the
            // points above and below it) may run off by a quarter tile (`tipOff`).
            const side = x < -0.5 ? -x : x - innerWidth;
            const sideOnly = y >= 0 && y <= innerHeight && side > 0;
            if (dx === 0 && innerHeight > innerWidth && sideOnly && side <= off * tw) continue;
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
    // Frame8: only portrait's side tips may lose their sides off screen (see above).
    [tiles, spread, tipOff] as const,
  );
}

const VIEWPORTS = [
  // Frame8: landscape keeps the island's whole cliff on screen above the bottom edge (the
  // board used to run off it), which costs about a tenth of the tile: 64.1 at 844×390.
  { name: '844x390', width: 844, height: 390, minW: 63.5, minH: 32 },
  { name: '667x375', width: 667, height: 375, minW: 55.5, minH: 32.5 },
  { name: '932x430', width: 932, height: 430, minW: 70.5, minH: 35.5 },
  // Portrait, frame8: a 58° pitch (was 68°) stands the units ~1.4× taller per tile, and the side
  // tips are cropped to their centres so the tile grows: 48.0 px at 360, 52.3 at 390, 56 at 430
  // (the crop's cap). The board sits on the caption bar. Frame9 left these alone on purpose:
  // seed 7 has nothing at a tip, so its crop is frame8's. A map with a house, unit or spawn on a
  // tip gives up ~2 px of tile to show it whole (49.9 at 390, 45.9 at 360; tested below).
  // polish14: the keep span keeps only the middle half of its end tiles and an empty tip's centre
  // may sit 12 px off screen, so the tiles grow: 58.8 at 390 (was 54.6), 54.2 at 360, 60 at 430.
  // edges16: a unit on a tip shows whole again (polish14 cut Osric in half on mill-dam), so
  // seed 7's framing gives that back: 54.6 at 390, 50.3 at 360 (430 still meets the cap).
  { name: '390x844', width: 390, height: 844, minW: 54.3, minH: 47.5 },
  { name: '360x780', width: 360, height: 780, minW: 50, minH: 43.8 },
  { name: '430x932', width: 430, height: 932, minW: 59.5, minH: 52.5 },
] as const;

// Frame9 (critic8 P1): maps with a house on a side tip (the-light, weir: the left tip; sea-wall,
// mill-dam: the right). Frame8's fixed crop cut those houses in half.
for (const vp of [
  // edges16: sea-wall's kept span now reaches both tips (whole tiles): 47.8 at 390, 44.0 at 360.
  { name: '390x844', width: 390, height: 844, minW: 47.5 },
  { name: '360x780', width: 360, height: 780, minW: 43.8 },
] as const) {
  test.describe(`frame9 tips @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: true, hasTouch: true });

    for (const map of ['the-light', 'sea-wall']) {
      test(`${map}: every house, unit and deploy tile is whole on screen`, async ({ page }) => {
        await boot(page, `${DEV_URL}?scene=maps&map=${map}&hand=1`);
        await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
        await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
        await frames(page);
        await still(page);
        const r = await page.evaluate(() => {
          const p = (window as unknown as Win).__sw.battle!;
          const b = p.state().battle!;
          const keep: { x: number; y: number }[] = [...b.deploy, ...b.units];
          b.tiles.forEach((t, i) => {
            if (t.kind === 'house') keep.push({ x: i % b.width, y: Math.floor(i / b.width) });
          });
          const tw = Math.abs(p.screenOf(4, 3).x - p.screenOf(3, 4).x);
          const bad = keep
            .map(({ x, y }) => ({ x, y, s: p.screenOf(x, y) }))
            .filter(({ s }) => s.x - tw / 2 < -0.5 || s.x + tw / 2 > innerWidth + 0.5)
            .map(({ x, y, s }) => `${x},${y} at ${s.x.toFixed(1)}`);
          return { tw, bad, n: keep.length };
        });
        console.log(`[board5] frame9 ${vp.name} ${map}: tile ${r.tw.toFixed(1)}, ${r.n} kept`);
        expect(r.bad).toEqual([]);
        expect(r.tw).toBeGreaterThanOrEqual(vp.minW);
        await shot(page, `board5/frame9-${map}-${vp.name}`);
      });
    }
  });
}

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
      // calm16 (R-10.1b): on the calm turn the portrait crop also keeps the opening marks on the
      // board's far tips whole, so the board is a little smaller; from the first rise on it is
      // as large as before. Measure it there.
      await pastCalm(page);
      await page.waitForTimeout(800);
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

      await abilityButton(page, 'Bolt').tap();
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

    test('D-030c: once a wright is picked, Move and an ability never move the board', async ({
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
      let f0 = await frame();
      expect(f0[0]).toBe(1);
      // Landscape: not a px of movement. Portrait: the same zoom, and at most a sideways slide of
      // the whole board (frame8: the crop pans a few px at most, both tip centres stay on screen;
      // frame9 keeps that: on seed 7 the crop is frame8's).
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
      // The whole board is on screen (portrait: bar the side tips' outer parts) and clear of the HUD.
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
      await still(page);
      // edges16: a pick's lit tiles join the kept span, so the pick may ease the board out (never
      // in) once, to show an empty side tip in her reach whole. From then on, through Move, the
      // ability and putting her down, not a px of movement (D-030c's aim rule holds).
      const picked = await frame();
      expect(picked[0]).toBe(f0[0]);
      expect(Math.abs(picked[5]! - picked[3]!)).toBeLessThanOrEqual(
        Math.abs(f0[5]! - f0[3]!) + 0.3,
      );
      f0 = picked;
      same(await frame());
      // With the bottom strip's commands up, the board is still whole and clear of the HUD.
      // polish14: the pick's follow slides the board to put her lit tiles on screen (edges16:
      // whole), so the far (unlit) tip may run off by up to ~0.4 of a tile while she is picked.
      expect((await measure(page, null, 0.3, 0.45)).bad).toEqual([]);
      await shot(page, `board5/e2e-${vp.name}-8x8-selected`);

      await abilityButton(page, 'Bolt').tap();
      await settle();
      await still(page);
      same(await frame());
      expect((await measure(page, null, 0.3, 0.45)).bad).toEqual([]);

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
