/**
 * gap33b.
 *  1. Hint speed: the scene reads the Hint's plan and ★ outlook ahead in idle time, so the first
 *     Hint tap of a turn no longer runs the playout on the spot. Measured on the real daily, tap
 *     by tap (`hintTimes`, dev): the median stays under 50 ms (the long-task line).
 *  2. The bonus pill carries the outlook ("On track" / "At risk") without a Hint tap, from turn
 *     2 on (hint34: none on the calm opening turn). It fits:
 *     inside the screen and the top bar, its tag not cut, its tap box 44 px, nothing in the HUD
 *     spilling, at 360x640, 360x640 Larger, 390x844 Larger and 667x375. A polite live line says it.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to GAP33B_SHOTS when set.
 */
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  hintTimes(): number[];
  hintWarmed(): boolean;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}

const SHOTS = process.env.GAP33B_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw?.battle;
      if (!b) return false;
      if (b.busy()) b.skip();
      return !b.busy();
    },
    undefined,
    { timeout: 60_000 },
  );
  await frames(page);
}

/** The page's clock reads noon UTC of `date` from its first script on. */
async function today(page: Page, date: string): Promise<void> {
  await page.addInitScript(
    (at) => {
      const Real = Date;
      const off = at - Real.now();
      class Shifted extends Real {
        constructor(...a: unknown[]) {
          if (a.length === 0) super(Real.now() + off);
          else super(...(a as [number]));
        }
        static override now(): number {
          return Real.now() + off;
        }
      }
      (window as unknown as { Date: DateConstructor }).Date = Shifted as unknown as DateConstructor;
    },
    Date.parse(`${date}T12:00:00Z`),
  );
}

async function intoDaily(page: Page, date: string, larger = false): Promise<void> {
  await today(page, date);
  await boot(page, DEV_URL);
  if (larger) {
    await page.getByTestId('title-settings').click();
    await page.getByTestId('set-text-larger').click();
    await page.getByTestId('set-done').click();
  }
  await page.getByTestId('daily').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await idle(page);
  await page.evaluate(() => document.fonts.ready);
}

/** End the calm opening turn and wait for turn 2, cards cleared. */
async function toTurnTwo(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' }));
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle!;
      if (b.busy()) b.skip();
      const s = b.state().battle;
      return !b.busy() && s?.phase === 'player' && s.turn === 2;
    },
    undefined,
    { timeout: 60_000 },
  );
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.click();
    await frames(page);
  }
  await idle(page);
}

const warmed = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Win).__sw.battle!.hintWarmed(), undefined, {
    timeout: 30_000,
  });

/** The pill, its tag and the top bar, read from the live page. */
async function pillFit(page: Page) {
  return page.evaluate(() => {
    const pill = document.querySelector<HTMLElement>('[data-testid="bonus-chip"]')!;
    const tag = pill.querySelector<HTMLElement>('.sw-turn__bonusmiss')!;
    const box = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
    };
    const turn = document.querySelector('.sw-turn')!;
    const pause = document.querySelector('.sw-turn__btns');
    return {
      pill: box(pill),
      tag: box(tag),
      tagShown: getComputedStyle(tag).display !== 'none' && tag.getClientRects().length > 0,
      tagCut: tag.scrollWidth > tag.clientWidth + 1,
      turn: box(turn),
      pause: pause ? box(pause) : null,
      vw: innerWidth,
      vh: innerHeight,
    };
  });
}

test.describe('Hint speed', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('Daily 12-28: the first Hint tap of each turn is quick (read ahead in idle time)', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await intoDaily(page, '2026-12-28');
    const firsts: number[] = [];
    for (let turn = 0; turn < 4; turn++) {
      const ph = await page.evaluate(
        () => (window as unknown as Win).__sw.battle!.state().battle?.phase,
      );
      if (ph !== 'player') break;
      await warmed(page);
      const before = (
        await page.evaluate(() => (window as unknown as Win).__sw.battle!.hintTimes())
      ).length;
      await page.locator('.sw-ctl__hint').tap();
      await frames(page);
      const times = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hintTimes());
      expect(times.length).toBe(before + 1);
      firsts.push(times.at(-1)!);
      // End the turn as the player would, after the first tap.
      await page.evaluate(() => {
        const b = (window as unknown as Win).__sw.battle!;
        const end = b.legal().find((a) => a.type === 'endTurn');
        if (end) b.dispatch(end);
      });
      await idle(page);
    }
    const sorted = [...firsts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    const line = `first Hint tap per turn, ms: ${firsts.map((t) => t.toFixed(1)).join(', ')}`;
    test.info().annotations.push({ type: 'gap33b', description: line });
    if (SHOTS) writeFileSync(`${SHOTS}/timing.txt`, `${line}\n`, { flag: 'a' });
    expect(firsts.length).toBeGreaterThanOrEqual(3);
    expect(median).toBeLessThan(50);
  });
});

const TRACK = copy('battle.bonus.outlook.track');
const RISK = copy('battle.bonus.outlook.risk');

for (const [w, hgt, larger] of [
  [360, 640, false],
  [360, 640, true],
  [390, 844, true],
  [667, 375, false],
  [667, 375, true],
] as const) {
  const tag = `${w}x${hgt}${larger ? '-larger' : ''}`;
  test.describe(`the ★ outlook on the pill, ${tag}`, () => {
    test.use({ viewport: { width: w, height: hgt }, hasTouch: true, isMobile: true });
    for (const [date, want, word] of [
      ['2026-12-28', 'risk', RISK],
      ['2026-12-26', 'track', TRACK],
    ] as const) {
      test(`Daily ${date}: "${word}" shows, whole, without a Hint tap`, async ({ page }) => {
        test.setTimeout(120_000);
        await intoDaily(page, date, larger);
        const pill = page.getByTestId('bonus-chip');
        // hint34 (panel23i-a #2): no tag on the calm opening turn, before any move (nothing
        // can be sunk yet, so nothing is "at risk"); it reads from turn 2 on.
        await warmed(page);
        await frames(page);
        await expect(pill).not.toHaveAttribute('data-outlook', /./);
        await toTurnTwo(page);
        await expect(pill).toHaveAttribute('data-outlook', want);
        await expect(pill).toHaveAttribute('aria-label', new RegExp(word));
        await snap(page, `${date}-${tag}`);
        const f = await pillFit(page);
        expect(f.tagShown).toBe(true);
        expect(f.tagCut).toBe(false);
        expect(f.pill.l).toBeGreaterThanOrEqual(0);
        expect(f.pill.r).toBeLessThanOrEqual(f.vw);
        expect(f.pill.t).toBeGreaterThanOrEqual(0);
        expect(f.pill.h).toBeGreaterThanOrEqual(44 - 0.5);
        // The tag sits inside the painted pill.
        expect(f.tag.l).toBeGreaterThanOrEqual(f.pill.l - 0.5);
        expect(f.tag.r).toBeLessThanOrEqual(f.pill.r + 0.5);
        if (f.pause)
          expect(
            f.pill.r <= f.pause.l + 0.5 ||
              f.pill.l >= f.pause.r - 0.5 ||
              f.pill.b <= f.pause.t ||
              f.pill.t >= f.pause.b,
          ).toBe(true);
        expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
        // Said politely, once, when it is a risk (a quiet "on track" start says nothing).
        const live = page.getByTestId('bonus-say');
        await expect(live).toHaveAttribute('aria-live', 'polite');
        if (want === 'risk') await expect(live).toContainText(copy('battle.bonus.state.risk'));
        else await expect(live).toHaveText('');
      });
    }
  });
}
