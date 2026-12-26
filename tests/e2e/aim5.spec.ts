/**
 * The aim5 lane (docs/workstreams/aim5.md): while a wright is picked the player still sees every
 * threat.
 *
 * On the real 8×8 battle (seed 7) at four phone viewports, unselected, with Wren picked, and
 * with her Bolt armed: every unit (feet, head, both sides), every house (roof and eaves), every
 * tile a Drowned intent hits, every spawn and squall mark and every lit tile is on screen and clear of the
 * HUD. Since D-030c a pick or an armed ability never zooms or pans (the aim zoom is gone), so
 * this guards the fixed turn framing. Tile sizes are printed for the log.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/aim5/.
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
type C = { x: number; y: number };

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
    await frames(page);
    await page.waitForTimeout(40);
  }
}

/**
 * Everything that must be seen, checked against the live DOM: each point on screen and not
 * under a `.sw-hud` / `.sw-float` widget. Intent tiles come from the rules (src/rules/drowned.ts,
 * loaded from the dev server), so the check does not lean on the render code under test.
 */
function measure(page: Page, lit: readonly C[]) {
  return page.evaluate(async (litList) => {
    const p = (window as unknown as Win).__sw.battle!;
    const b = p.state().battle!;
    const url = '/src/rules/drowned.ts';
    const rules = (await import(/* @vite-ignore */ url)) as {
      intentTiles(ctx: unknown, intent: unknown, from: C, u: unknown): C[];
    };
    const a = p.screenOf(0, 0);
    const n = p.screenOf(1, 0);
    const tw = 2 * Math.abs(n.x - a.x);
    const th = 2 * Math.abs(n.y - a.y);
    const bad: string[] = [];
    const check = (t: C, what: string, pts: readonly number[]): void => {
      const c = p.screenOf(t.x, t.y);
      for (let i = 0; i < pts.length; i += 2) {
        const x = c.x + pts[i]! * tw;
        const y = c.y - pts[i + 1]! * th;
        // Half a px of rounding at the side, as board5 allows (a corner house's centre sat at
        // x = -0.4 at 360 wide once board3's 56 px tiles framed a Drowned on the far tip).
        if (x < -0.5 || x > innerWidth + 0.5 || y < 0 || y > innerHeight) {
          // Board3's portrait crop (board5's rule): a side sample past the screen's side reads,
          // so long as the tile's centre (checked first) is on screen.
          const side = i > 0 && pts[i]! !== 0 && y >= 0 && y <= innerHeight;
          if (innerHeight > innerWidth && side) continue;
          // integrate15: polish14's portrait crop lets an *empty* side tip's centre sit up to 12 px
          // off screen (PORTRAIT_CROP_KEEP in src/render/index.ts), and a pick's follow now keeps
          // the threats in view first (it used to pan a far Drowned off to show the reach). So a
          // lit tile with nothing on it may sit that far past the side, its inner half still on
          // screen and tappable. Units, intents, spawns and houses keep the strict check.
          const emptyLit =
            what === 'lit' && !b.units.some((u) => u.hp > 0 && u.x === t.x && u.y === t.y);
          if (innerHeight > innerWidth && emptyLit && x >= -12.5 && x <= innerWidth + 12.5)
            continue;
          bad.push(`${what} ${t.x},${t.y} off screen`);
          return;
        }
        const hud = document.elementFromPoint(x, y)?.closest('.sw-hud, .sw-float');
        if (hud) {
          bad.push(`${what} ${t.x},${t.y} under ${hud.className}`);
          return;
        }
      }
    };
    let threats = 0;
    const ctx = { c: null, s: b, ev: [] };
    for (const u of b.units) {
      if (u.hp <= 0) continue;
      const k = u.size;
      const body = [0, 0, 0, 0.6 * k, -0.18 * k, 0.35 * k, 0.18 * k, 0.35 * k];
      check({ x: u.x + (k - 1) / 2, y: u.y + (k - 1) / 2 }, u.id, body);
      const it = (u as { intent?: unknown }).intent;
      if (u.side === 'drowned' && it && !(u as { frozen?: boolean }).frozen) {
        for (const t of rules.intentTiles(ctx, it, { x: u.x, y: u.y }, u)) {
          threats++;
          // The ring's four corners, a little in.
          check(t, `intent of ${u.id}`, [0, 0, -0.4, 0, 0.4, 0, 0, 0.4, 0, -0.4]);
        }
      }
    }
    for (const s of b.spawns) check(s, 'spawn', [0, 0]);
    const card = b.almanac.current;
    if (card?.kind === 'squall') for (const m of card.marks) check(m, 'squall mark', [0, 0]);
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        if (b.tiles[y * b.width + x]!.kind !== 'house') continue;
        check({ x, y }, 'house', [0, 0, 0, 0.4, -0.3, 0.15, 0.3, 0.15]);
      }
    }
    for (const t of litList) check(t, 'lit', [0, 0]);
    return { tw, th, bad, threats, zoom: p.zoom() };
  }, lit);
}

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390 },
  { name: '667x375', width: 667, height: 375 },
  { name: '390x844', width: 390, height: 844 },
  { name: '360x780', width: 360, height: 780 },
] as const;

const fmt = (m: { tw: number; th: number; zoom: number }): string =>
  `${m.tw.toFixed(1)} x ${m.th.toFixed(1)} zoom ${m.zoom.toFixed(2)}`;

/** Pick Wren, then arm her Bolt: every threat stays seen and clear of the HUD each time. */
async function pickAndBolt(page: Page, tag: string): Promise<void> {
  const wren = await page.evaluate(() => {
    const p = (window as unknown as Win).__sw.battle!;
    const u = p.state().battle!.units.find((x) => x.id === 'wren')!;
    return { x: u.x, y: u.y, at: p.screenOf(u.x, u.y) };
  });
  await page.touchscreen.tap(wren.at.x, wren.at.y);
  await frames(page);
  await still(page);
  const moves = await page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.legal()
      .filter((a) => a.type === 'move' && a.unit === 'wren')
      .map((a) => ({ x: (a as C).x, y: (a as C).y })),
  );
  expect(moves.length).toBeGreaterThan(0);
  const sel = await measure(page, [{ x: wren.x, y: wren.y }, ...moves]);
  console.log(`[aim5] ${tag}: selected ${fmt(sel)}`);
  expect(sel.bad).toEqual([]);
  await shot(page, `aim5/${tag}-selected`);

  await abilityButton(page, 'Bolt').tap();
  await frames(page);
  await still(page);
  const targets = await page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.legal()
      .filter((a) => a.type === 'ability' && a.unit === 'wren' && a.ability === 'bolt')
      .map((a) => ({ x: (a as C).x, y: (a as C).y })),
  );
  expect(targets.length).toBeGreaterThan(0);
  const bolt = await measure(page, [{ x: wren.x, y: wren.y }, ...targets]);
  console.log(`[aim5] ${tag}: bolt armed ${fmt(bolt)}`);
  expect(bolt.bad).toEqual([]);
  // D-030c: arming never re-zooms.
  expect(bolt.zoom).toBe(1);
  await shot(page, `aim5/${tag}-bolt`);
}

for (const vp of VIEWPORTS) {
  test.describe(`aim5 ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('a picked wright and an armed Bolt keep every threat in view and clear of the HUD', async ({
      page,
    }) => {
      await openTurn(page);
      // calm16: turn 1 is the calm set-up turn (no Drowned yet); the threats come on turn 2.
      await pastCalm(page);
      await still(page);
      const base = await measure(page, []);
      console.log(`[aim5] ${vp.name}: unselected ${fmt(base)}`);
      expect(base.threats).toBeGreaterThan(0);
      expect(base.bad).toEqual([]);
      await shot(page, `aim5/${vp.name}`);

      await pickAndBolt(page, vp.name);
    });

    test('on the next turn too, after the Drowned have moved', async ({ page }) => {
      await openTurn(page);
      await pastCalm(page);
      // End turn takes two taps; then the Drowned act and turn 2 begins.
      await page.locator('button.sw-end__btn').tap();
      await frames(page);
      await page.locator('button.sw-end__btn').tap();
      await page.waitForFunction(
        () => {
          const b = (window as unknown as Win).__sw.battle!;
          const s = b.state().battle!;
          return s.turn === 3 && s.phase === 'player' && !b.busy();
        },
        null,
        { timeout: 60_000 },
      );
      await frames(page);
      await still(page);
      const base = await measure(page, []);
      expect(base.bad).toEqual([]);
      await pickAndBolt(page, `${vp.name}-t2`);
    });
  });
}
