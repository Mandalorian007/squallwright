/**
 * fix26c (panel23d): what the board and the turn slot draw stays clear of each other. A "Kills"
 * chip never sits on a house; two chips on neighbouring targets never stack; battle 3's Osric and
 * Hesper stand on their own tiles and the picked hero's plate stays off the other's head;
 * landscape's stars stay off the first hero card.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL } from './helpers';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
      screenOf(x: number, y: number): { x: number; y: number };
    } | null;
  };
  __swOverflows?: () => unknown[];
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Opens a map's battle and taps past its intro card, on the calm opening turn. */
async function openCalm(page: Page, map: string, lang = 'en'): Promise<void> {
  await boot(page, `${DEV_URL}?scene=maps&map=${map}&hand=1&lang=${lang}`);
  await page.waitForFunction(
    () =>
      !!document.querySelector('.sw-intro__go') ||
      (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
  );
  const go = page.locator('.sw-intro__go');
  if (await go.isVisible()) await go.click();
  await settle(page);
}

async function settle(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (!b) return false;
      if (b.busy()) {
        b.skip();
        return false;
      }
      return b.state().battle?.phase === 'player';
    },
    undefined,
    { timeout: 60_000, polling: 50 },
  );
}

/** Moves a unit to a tile through the dev probe's legal actions. */
async function move(page: Page, unit: string, x: number, y: number): Promise<void> {
  const ok = await page.evaluate(
    ([u, tx, ty]) => {
      const b = (window as unknown as Win).__sw.battle!;
      const a = b
        .legal()
        .find((m) => m.type === 'move' && m.unit === u && m.x === tx && m.y === ty);
      if (!a) return false;
      b.dispatch(a);
      return true;
    },
    [unit, x, y] as const,
  );
  expect(ok, `${unit} to ${x},${y}`).toBe(true);
  await settle(page);
}

async function endTurn(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' }));
  await page.waitForTimeout(100);
  await settle(page);
}

/** Taps a unit on the board by its tile. */
async function tapUnit(page: Page, id: string): Promise<void> {
  const p = await page.evaluate((u) => {
    const b = (window as unknown as Win).__sw.battle!;
    const unit = b.state().battle!.units.find((x) => x.id === u)!;
    return b.screenOf(unit.x, unit.y);
  }, id);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(500);
}

const chips = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-peek[data-on="true"]')].map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

test.describe('fix26c landscape board chips', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('a "Kills" chip never covers a house', async ({ page }) => {
    test.setTimeout(120_000);
    await openCalm(page, 'millrace');
    await endTurn(page);
    await tapUnit(page, 'wren');
    const on = await chips(page);
    expect(on.length).toBeGreaterThan(0);
    // Each house's walls and roof: a strip over its tile, a tile wide and over a tile tall.
    const houses = await page.evaluate(() => {
      const sw = (window as unknown as Win).__sw.battle!;
      const b = sw.state().battle!;
      const out: Box[] = [];
      b.tiles.forEach((t, i) => {
        if (t.kind !== 'house') return;
        const x = i % b.width;
        const y = (i - x) / b.width;
        const c = sw.screenOf(x, y);
        const half = Math.abs(sw.screenOf(x + 1, y).x - c.x);
        out.push({ x: c.x - half * 0.5, y: c.y - half * 1.4, w: half, h: half * 1.4 });
      });
      return out;
    });
    expect(houses.length).toBeGreaterThan(0);
    for (const c of on)
      for (const h of houses) expect(overlap(c, h), JSON.stringify({ c, h })).toBe(false);
  });
});

test.describe('fix26c battle 3 (reedbeds)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('Osric and Hesper keep their own tiles; chips and plates do not stack', async ({ page }) => {
    test.setTimeout(120_000);
    await openCalm(page, 'reedbeds');
    // The hint's move: Hesper beside Osric, the shape the panel saw as one unit.
    await move(page, 'hesper', 2, 5);
    const tiles = await page.evaluate(() =>
      (window as unknown as Win).__sw
        .battle!.state()
        .battle!.units.filter((u) => u.hp > 0)
        .map((u) => `${u.x},${u.y}`),
    );
    expect(new Set(tiles).size).toBe(tiles.length);
    // Hesper picked: her plate stays off Osric's head.
    await tapUnit(page, 'hesper');
    const head = await page.evaluate(() => {
      const sw = (window as unknown as Win).__sw.battle!;
      const o = sw.state().battle!.units.find((u) => u.id === 'osric')!;
      const c = sw.screenOf(o.x, o.y);
      const half = Math.abs(sw.screenOf(o.x + 1, o.y).x - c.x);
      return { x: c.x - half * 0.5, y: c.y - half * 2, w: half, h: half * 1.4 };
    });
    const plates = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sw-hp')]
        .filter((e) => {
          const s = getComputedStyle(e);
          return (
            e.getClientRects().length > 0 &&
            s.display !== 'none' &&
            s.visibility !== 'hidden' &&
            s.opacity !== '0'
          );
        })
        .map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
    );
    for (const p of plates) expect(overlap(p, head), JSON.stringify({ p, head })).toBe(false);
    for (let i = 0; i < plates.length; i++)
      for (let j = i + 1; j < plates.length; j++)
        expect(overlap(plates[i]!, plates[j]!)).toBe(false);
    // Wren picked: her bolt previews both beetles, one chip each, with clear space between.
    await tapUnit(page, 'wren');
    const on = await chips(page);
    expect(on.length).toBeGreaterThanOrEqual(2);
    const grown = (b: Box): Box => ({ x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
    for (let i = 0; i < on.length; i++)
      for (let j = i + 1; j < on.length; j++)
        expect(overlap(grown(on[i]!), on[j]!), JSON.stringify([on[i], on[j]])).toBe(false);
  });
});

test.describe('fix26c landscape stars', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('the stars in reach sit clear of the hero cards and the turn box', async ({ page }) => {
    test.setTimeout(120_000);
    await openCalm(page, 'millrace');
    for (const calm of [true, false]) {
      if (!calm) await endTurn(page);
      const r = await page.evaluate(() => {
        const box = (e: Element | null) => {
          if (!e || !e.getClientRects().length) return null;
          const b = e.getBoundingClientRect();
          return { x: b.x, y: b.y, w: b.width, h: b.height };
        };
        return {
          stars: box(document.querySelector('.sw-turn__stars')),
          turn: box(document.querySelector('.sw-turn__text')),
          // The pill as drawn: its 44 px tap area is a transparent border around it.
          bonus: (() => {
            const e = document.querySelector<HTMLElement>('.sw-turn__bonus');
            const b = box(e);
            if (!e || !b) return null;
            const cs = getComputedStyle(e);
            const t = parseFloat(cs.borderTopWidth);
            return { ...b, y: b.y + t, h: b.h - t - parseFloat(cs.borderBottomWidth) };
          })(),
          aim: box(document.querySelector('.sw-turn__aim:not([hidden])')),
          btns: box(document.querySelector('.sw-turn__btns')),
          cards: [...document.querySelectorAll('.sw-wcard')].map(box).filter((b) => b !== null),
          hud: (window as unknown as Win).__swOverflows?.() ?? [],
        };
      });
      expect(r.stars).not.toBeNull();
      expect(r.cards.length).toBeGreaterThan(0);
      // The old tab touched the first card's top edge (its border and shadow drew over it):
      // the stars keep 4 px of clear space from every card.
      const s = r.stars!;
      const near = { x: s.x - 4, y: s.y - 4, w: s.w + 8, h: s.h + 8 };
      for (const c of r.cards) expect(overlap(near, c), 'stars on a hero card').toBe(false);
      expect(overlap(s, r.btns!), 'stars on the sound/pause buttons').toBe(false);
      expect(overlap(r.stars!, r.turn!), 'stars on the turn box').toBe(false);
      if (r.bonus) expect(overlap(r.stars!, r.bonus), 'stars on the bonus pill').toBe(false);
      if (r.aim) expect(overlap(r.stars!, r.aim), 'stars on the name line').toBe(false);
      expect(r.hud).toEqual([]);
    }
  });
});
