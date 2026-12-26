/**
 * The tap4 lane (docs/workstreams/tap4.md): bigger taps on phones.
 *
 *   - tile size on the real 8×8 battle at the phone viewports, unselected and with a wright
 *     picked (printed for the log), with a floor per viewport across and down. Portrait's floor
 *     is the portrait tap size (frame8: 48-56 px across, side tips cropped to their centres);
 *   - picked or not (D-030c: a pick never zooms; in portrait it may pan sideways to show her
 *     moves, board3), no unit, house or lit tile sits under a HUD element, and every lit tile is
 *     on screen;
 *   - a tap a little off a lit tile still lands on it, and a tap on a wright's body picks her.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/tap4/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  selection(): { unit: string | null; armed: Action | null };
  history(): { action: Action }[];
  screenOf(x: number, y: number): { x: number; y: number };
  zoom(): number;
}
type Win = { __sw: { battle: Probe | null } };
type C = { x: number; y: number };

/** The 8×8 battle, auto-deployed (D-032), on the first player turn. */
async function openTurn(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=7`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  // Already deployed (D-032): the battle opens straight into the player's turn.
  await page.waitForFunction(
    () => (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
  );
  await frames(page);
  await still(page);
}

/** Wait until the camera has stopped moving. */
async function still(page: Page): Promise<void> {
  let last = { x: Number.NaN, y: Number.NaN, z: Number.NaN };
  let n = 0;
  for (let i = 0; i < 60 && n < 3; i++) {
    const p = await page.evaluate(() => {
      const b = (window as unknown as Win).__sw.battle!;
      return { ...b.screenOf(0, 0), z: b.zoom() };
    });
    n =
      Math.abs(p.x - last.x) < 0.2 && Math.abs(p.y - last.y) < 0.2 && Math.abs(p.z - last.z) < 1e-3
        ? n + 1
        : 0;
    last = p;
    // Real frames between samples, so a render loop stalled under load is not "still".
    await frames(page);
    await page.waitForTimeout(40);
  }
}

/**
 * Tile size, and every unit, house and `lit` tile that sits under a HUD element (its tile's
 * centre, and points up and across where a body or a roof stands). `lit` tiles must also be on screen;
 * units and houses may be off it (a pinch zoom), but never under the HUD.
 */
function measure(page: Page, lit: readonly C[]) {
  return page.evaluate((litList) => {
    const p = (window as unknown as Win).__sw.battle!;
    const b = p.state().battle!;
    const a = p.screenOf(0, 0);
    const n = p.screenOf(1, 0);
    const tw = 2 * Math.abs(n.x - a.x);
    const th = 2 * Math.abs(n.y - a.y);
    const bad: string[] = [];
    // Centre, roof, and both eaves.
    const HOUSE = [0, 0, 0, 0.4, -0.3, 0.15, 0.3, 0.15];
    const check = (t: C, what: string, mustShow: boolean, pts: readonly number[]): void => {
      const c = p.screenOf(t.x, t.y);
      for (let i = 0; i < pts.length; i += 2) {
        const x = c.x + pts[i]! * tw;
        const y = c.y - pts[i + 1]! * th;
        if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) {
          // integrate15 (as aim5): a pick's follow keeps the threats in view first, and polish14's
          // portrait crop lets an empty side tip's centre sit up to 12 px past the side (a move
          // tile is always empty), its inner half still on screen and tappable.
          const tip =
            what === 'lit' &&
            innerHeight > innerWidth &&
            y >= 0 &&
            y <= innerHeight &&
            x >= -12.5 &&
            x <= innerWidth + 12.5;
          if (mustShow && !tip) bad.push(`${what} ${t.x},${t.y} off screen`);
          continue;
        }
        const el = document.elementFromPoint(x, y);
        const hud = el?.closest('.sw-hud, .sw-float');
        if (hud) {
          bad.push(`${what} ${t.x},${t.y} under ${hud.className}`);
          return;
        }
      }
    };
    for (const u of b.units) {
      if (u.hp <= 0) continue;
      // Feet, head, and both sides of the body.
      const k = u.size;
      const body = [0, 0, 0, 0.6 * k, -0.18 * k, 0.35 * k, 0.18 * k, 0.35 * k];
      check({ x: u.x + (k - 1) / 2, y: u.y + (k - 1) / 2 }, u.id, false, body);
    }
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        if (b.tiles[y * b.width + x]!.kind === 'house') check({ x, y }, 'house', false, HOUSE);
      }
    }
    for (const t of litList) check(t, 'lit', true, [0, 0]);
    return { tw, th, bad, zoom: p.zoom() };
  }, lit);
}

const VIEWPORTS = [
  // board6 (polish wave 5) gave the landscape bottom blocks 10 px off the edge and the board 8 px
  // off the bottom (critic5 #4), which cost under a pixel of tile width: 71.4 at 844×390 and
  // 79.7 at 932×430 (and about 0.3 px of height). The floors follow, under a px down; board5
  // keeps its own 71 floor.
  // Frame8: landscape shows the island's whole cliff (64.1 at 844×390); portrait crops the side
  // tips to their centres at a 58° pitch (board5's floors). Frame9: unchanged here (seed 7 has
  // nothing on a tip); a map with a house on a tip trades ~2 px of tile to show it whole.
  { name: '844x390', width: 844, height: 390, minW: 63.5, minH: 32 },
  { name: '667x375', width: 667, height: 375, minW: 55.5, minH: 32.5 },
  { name: '932x430', width: 932, height: 430, minW: 70.5, minH: 35.5 },
  { name: '390x844', width: 390, height: 844, minW: 52, minH: 44 },
  { name: '360x780', width: 360, height: 780, minW: 47.5, minH: 40.5 },
  { name: '430x932', width: 430, height: 932, minW: 55.5, minH: 47 },
] as const;

const wrenMoves = (page: Page): Promise<C[]> =>
  page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.legal()
      .filter((a) => a.type === 'move' && a.unit === 'wren')
      .map((a) => ({ x: (a as C).x, y: (a as C).y })),
  );

const wrenAt = (page: Page): Promise<C & { at: C }> =>
  page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((x) => x.id === 'wren')!;
    return { x: u.x, y: u.y, at: p.screenOf(u.x, u.y) };
  });

for (const vp of VIEWPORTS) {
  test.describe(`tap4 ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('tiles are big, a picked wright leaves the framing be, and the HUD covers nothing', async ({
      page,
    }) => {
      await openTurn(page);
      const base = await measure(page, []);
      console.log(
        `[tap4] ${vp.name}: unselected tile ${base.tw.toFixed(1)} x ${base.th.toFixed(1)} zoom ${base.zoom.toFixed(2)}`,
      );
      expect(base.bad).toEqual([]);
      expect(base.tw).toBeGreaterThanOrEqual(vp.minW);
      expect(base.th).toBeGreaterThanOrEqual(vp.minH);
      await shot(page, `tap4/${vp.name}`);

      const wren = await wrenAt(page);
      await page.touchscreen.tap(wren.at.x, wren.at.y);
      await frames(page);
      await still(page);
      const moves = await wrenMoves(page);
      expect(moves.length).toBeGreaterThan(0);
      const sel = await measure(page, [{ x: wren.x, y: wren.y }, ...moves]);
      console.log(
        `[tap4] ${vp.name}: selected tile ${sel.tw.toFixed(1)} x ${sel.th.toFixed(1)} zoom ${sel.zoom.toFixed(2)}`,
      );
      expect(sel.bad).toEqual([]);
      // D-030c: a pick never zooms (in portrait it may slide the board sideways to show her
      // moves; every one of them is on screen, checked above).
      expect(sel.zoom).toBe(1);
      expect(sel.th).toBeCloseTo(base.th, 1);
      await shot(page, `tap4/${vp.name}-selected`);

      // Putting her down leaves the whole board where it was.
      await page.locator('.sw-abil__cancel').tap();
      await frames(page);
      await still(page);
      const back = await measure(page, []);
      expect(back.zoom).toBe(1);
      expect(back.bad).toEqual([]);
    });

    test('a tap off a lit tile lands on it, and a wright is picked by her body', async ({
      page,
    }) => {
      await openTurn(page);
      // Her body: a tap past her tile's top corner (on the tile behind her), on the figure,
      // picks her.
      const wren = await wrenAt(page);
      const th = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        return 2 * Math.abs(p.screenOf(1, 0).y - p.screenOf(0, 0).y);
      });
      await page.touchscreen.tap(wren.at.x, wren.at.y - th * 0.65);
      await frames(page);
      await still(page);
      expect(
        await page.evaluate(() => (window as unknown as Win).__sw.battle!.selection().unit),
      ).toBe('wren');

      // A lit tile with a bare, unlit neighbour: tap 15 px from its centre towards that one.
      const moves = await wrenMoves(page);
      const aim = await page.evaluate(
        ([list, w]) => {
          const p = (window as unknown as Win).__sw.battle!;
          const b = p.state().battle!;
          const lit = new Set(list.map((m) => `${m.x},${m.y}`));
          const busy = new Set(b.units.map((u) => `${u.x},${u.y}`));
          for (const m of list) {
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ] as const) {
              const n = { x: m.x + dx, y: m.y + dy };
              if (n.x < 0 || n.y < 0 || n.x >= b.width || n.y >= b.height) continue;
              const k = `${n.x},${n.y}`;
              if (lit.has(k) || busy.has(k) || (n.x === w.x && n.y === w.y)) continue;
              const a = p.screenOf(m.x, m.y);
              const c = p.screenOf(n.x, n.y);
              const d = Math.hypot(c.x - a.x, c.y - a.y);
              const tap = { x: a.x + ((c.x - a.x) / d) * 15, y: a.y + ((c.y - a.y) / d) * 15 };
              const el = document.elementFromPoint(tap.x, tap.y);
              if (el?.closest('.sw-hud, .sw-float')) continue;
              return { m, tap };
            }
          }
          return null;
        },
        [moves, { x: wren.x, y: wren.y }] as const,
      );
      expect(aim).not.toBeNull();
      await page.touchscreen.tap(aim!.tap.x, aim!.tap.y);
      await frames(page);
      // taps2: the move commits on that one tap.
      const last = await page.evaluate(
        () => (window as unknown as Win).__sw.battle!.history().at(-1)?.action,
      );
      expect(last).toMatchObject({ type: 'move', unit: 'wren', x: aim!.m.x, y: aim!.m.y });
    });
  });
}
