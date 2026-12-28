/**
 * daily31 (panel23g-b #2: "sprites still stack on the dailies after Hint's moves").
 *
 * Plays two dailies (#14 and #17, the report's) by following the Hint, upright, and at every
 * stop reads each unit's body box and HP plate from the live render:
 *  - two units one straight in front of the other stand apart across the screen;
 *  - two units a column apart in one screen row are not pushed together;
 *  - no plate covers much of another unit's body.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to DAILY31_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, heroName } from './helpers';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  hinted(): Action | null;
  screenOf(x: number, y: number): { x: number; y: number };
  bodyOf(unit: string): Box | null;
}
interface Win {
  __sw: { battle: Probe | null };
}

test.use({ deviceScaleFactor: 2 });

const SHOTS = process.env.DAILY31_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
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

interface Read {
  /** Least across gap of two units one straight in front of the other, in tile widths. */
  column: number;
  /** Least across gap of two units a column apart in one row, in tile widths. */
  row: number;
  /** Most of another unit's body under a shown plate. */
  plate: number;
  pairs: number;
  plates: number;
}

/** Read the board as drawn: bodies, plates and the gaps between neighbours. */
function read(page: Page): Promise<Read> {
  return page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const units = b.state().battle!.units.filter((u) => u.hp > 0 && (u.size ?? 1) === 1);
    const o = b.screenOf(0, 0);
    const e = b.screenOf(1, 0);
    // A tile's half-diagonal across the screen: one step in x.
    const half = Math.abs(e.x - o.x);
    const body = new Map<string, { x: number; y: number; w: number; h: number }>();
    for (const u of units) {
      const r = b.bodyOf(u.id);
      if (r && r.w > 0) body.set(u.id, r);
    }
    const out = { column: 99, row: 99, plate: 0, pairs: 0, plates: 0 };
    for (const a of units) {
      for (const c of units) {
        const ra = body.get(a.id);
        const rc = body.get(c.id);
        if (a === c || !ra || !rc) continue;
        const gap = Math.abs(ra.x + ra.w / 2 - (rc.x + rc.w / 2)) / (2 * half);
        if (c.x - a.x === 1 && c.y - a.y === 1) {
          out.column = Math.min(out.column, gap);
          out.pairs++;
        }
        if (c.x - a.x === 1 && c.y - a.y === -1) out.row = Math.min(out.row, gap);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>('.sw-hp[data-u]')) {
      if (el.hidden) continue;
      const p = el.getBoundingClientRect();
      if (p.width === 0) continue;
      out.plates++;
      for (const [id, r] of body) {
        if (id === el.dataset.u) continue;
        const w = Math.min(p.right, r.x + r.w) - Math.max(p.left, r.x);
        const h = Math.min(p.bottom, r.y + r.h) - Math.max(p.top, r.y);
        if (w > 0 && h > 0) out.plate = Math.max(out.plate, (w * h) / (r.w * r.h));
      }
    }
    return out;
  });
}

for (const [date, n] of [
  ['2026-12-28', 14],
  ['2026-12-31', 17],
] as const) {
  test(`Daily #${n}: following the Hint, nobody stands on anybody (upright)`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await today(page, date);
    await boot(page, DEV_URL);
    await page.getByTestId('daily').click();
    await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
    await page.waitForFunction(
      () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
    );
    await idle(page);

    const worst: Read = { column: 99, row: 99, plate: 0, pairs: 0, plates: 0 };
    let stops = 0;
    let shots = 0;
    const look = async (tag: string): Promise<void> => {
      // The step aside eases in over a few tenths of a second.
      await page.waitForTimeout(500);
      const r = await read(page);
      stops++;
      if ((r.column < 99 || r.row < 1.2 || r.plate > 0.1) && shots < 14) {
        shots++;
        await snap(page, `d${n}-${tag}`);
      }
      worst.column = Math.min(worst.column, r.column);
      worst.row = Math.min(worst.row, r.row);
      worst.plate = Math.max(worst.plate, r.plate);
      worst.pairs += r.pairs;
      worst.plates += r.plates;
    };

    for (let turn = 1; turn <= 9; turn++) {
      const phase = await page.evaluate(
        () => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone',
      );
      if (phase !== 'player') break;
      await look(`t${turn}`);
      for (let step = 0; step < 8; step++) {
        const hint = page.locator('[data-action="hint"]');
        if (!(await hint.isVisible()) || !(await hint.isEnabled())) break;
        await hint.click();
        await frames(page);
        let act = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
        if (!act) {
          await hint.click();
          await frames(page);
          act = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
        }
        if (!act || act.type === 'endTurn') break;
        await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), act);
        await idle(page);
        const now = await page.evaluate(
          () => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone',
        );
        if (now !== 'player') break;
        await look(`t${turn}-${step + 1}`);
      }
      const still = await page.evaluate(
        () => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone',
      );
      if (still !== 'player') break;
      await page.evaluate(() =>
        (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' } as Action),
      );
      await idle(page);
    }

    test.info().annotations.push({ type: 'daily31', description: JSON.stringify(worst) });
    expect(stops).toBeGreaterThan(4);
    // One straight in front of another: apart across the screen (they stood at 0).
    if (worst.pairs > 0) expect(worst.column).toBeGreaterThan(0.08);
    // A column apart in one row (1 tile width): never pushed more than half a step together.
    expect(worst.row).toBeGreaterThan(0.9);
    // No plate over much of another body (the report's sat whole on Wren).
    expect(worst.plate).toBeLessThanOrEqual(0.45);
  });
}

// panel23g-b: "Hesper drew as a flat disc" while Osric was picked. She stood straight in front
// of Wren and ghosted for her. Two heroes in one column now step apart and both stay solid.
for (const [width, height, name] of [
  [390, 844, 'upright'],
  [844, 390, 'landscape'],
] as const) {
  test(`one hero straight in front of another: they stand apart (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, `${DEV_URL}?scene=battle&map=floodmeadow&seed=31`);
    await page.waitForFunction(
      () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
    );
    await idle(page);
    // A move that puts one hero on the tile straight in front of (or behind) another.
    const made = await page.evaluate(() => {
      const b = (window as unknown as Win).__sw.battle!;
      const heroes = b.state().battle!.units.filter((u) => u.side === 'wright' && u.hp > 0);
      for (const a of b.legal()) {
        if (a.type !== 'move') continue;
        for (const h of heroes) {
          if (h.id === a.unit) continue;
          const d = a.x - h.x;
          if (Math.abs(d) === 1 && a.y - h.y === d) {
            b.dispatch(a);
            const third = heroes.find((o) => o.id !== a.unit && o.id !== h.id);
            return { moved: a.unit, other: h.id, third: third?.id ?? null };
          }
        }
      }
      return null;
    });
    expect(made).not.toBeNull();
    await idle(page);
    await page.waitForTimeout(700);
    const still = await read(page);
    expect(still.pairs).toBeGreaterThan(0);
    // Alone in their column, each takes a full step: over a quarter of a tile's width apart.
    expect(still.column).toBeGreaterThan(0.2);
    expect(still.plate).toBeLessThanOrEqual(0.1);
    await snap(page, `column-${name}`);
    // Pick the third hero (the report's case): the pair still stands apart, plates clear.
    if (made?.third) {
      const who = heroName(made.third as 'wren' | 'osric' | 'hesper');
      await page.getByRole('button', { name: new RegExp(`^${who},`) }).click();
      await idle(page);
      await page.waitForTimeout(400);
      const picked = await read(page);
      expect(picked.column).toBeGreaterThan(0.2);
      expect(picked.plate).toBeLessThanOrEqual(0.1);
      await snap(page, `column-${name}-third-picked`);
    }
  });
}
