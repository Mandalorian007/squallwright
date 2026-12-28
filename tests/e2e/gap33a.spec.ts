/**
 * gap33a.
 *
 *  1. 667x375 landscape at Larger text, reached the way a player does it (a fresh profile,
 *     Settings → Larger, Start, the first battle; no state injected): the weather card still says
 *     what weather comes next. polish32 kept the forecast at 844x390; at 667 the card's rect was
 *     too short at Larger and the fit shed the whole line.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to GAP33A_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}

const SHOTS = process.env.GAP33A_SHOTS;
const DEBUG = !!process.env.GAP33A_DEBUG;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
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

/** Through the run's set-out screens and the story card, as a player taps them, into battle. */
async function intoBattle(page: Page): Promise<void> {
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
      const x = page.getByTestId(id);
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

/** The shown forecast line: its rect, text, and what else of the HUD crosses it. */
async function forecast(page: Page) {
  return page.evaluate(() => {
    const shown = [
      ...document.querySelectorAll<HTMLElement>('.sw-alm__next, .sw-alm__then'),
    ].filter((e) => e.offsetParent !== null && e.getClientRects().length > 0);
    const card = document.querySelector<HTMLElement>('.sw-alm')!;
    const c = card.getBoundingClientRect();
    const hits: string[] = [];
    const lines = shown.map((n) => {
      const r = n.getBoundingClientRect();
      // Every other HUD widget (not the card, nor anything inside it) must keep off the line.
      for (const o of document.querySelectorAll<HTMLElement>('.sw-hud, .sw-turn__bonus')) {
        if (o === card || card.contains(o) || o.offsetParent === null) continue;
        const q = o.getBoundingClientRect();
        if (q.width === 0 || q.height === 0) continue;
        if (
          r.left < q.right - 0.5 &&
          q.left < r.right - 0.5 &&
          r.top < q.bottom - 0.5 &&
          q.top < r.bottom - 0.5
        )
          hits.push(o.className);
      }
      // The line is on top where it is drawn: nothing covers its middle.
      const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      return {
        cls: n.className,
        text: (n.textContent ?? '').trim(),
        rect: [r.left, r.top, r.right, r.bottom],
        cutAcross: n.scrollWidth > n.clientWidth + 1,
        cutDown: n.scrollHeight > n.clientHeight + 1,
        onTop: !!top && (top === n || n.contains(top) || card.contains(top)),
      };
    });
    // What the game says comes next: the name the card's renderer filled in (top-bar.ts), shown
    // or not. Empty when no card follows (the last turn of a timed battle).
    const then = card.querySelector<HTMLElement>('.sw-alm__then');
    const name =
      then && !then.hidden
        ? (card.querySelector('.sw-alm__then-name')?.textContent ?? '').trim()
        : '';
    return {
      name,
      lines,
      hits,
      card: [c.left, c.top, c.right, c.bottom],
      fit: card.getAttribute('data-fit'),
      spill: card.scrollHeight - card.clientHeight,
      view: [window.innerWidth, window.innerHeight],
    };
  });
}

/** The card's forecast is up, whole, inside the card and the screen, with nothing over it. */
async function forecastShows(page: Page, tag: string): Promise<string> {
  const f = await forecast(page);
  await snap(page, tag);
  if (DEBUG) console.log(JSON.stringify(f));
  expect(f.lines.length, tag).toBeGreaterThanOrEqual(1);
  const line = f.lines[0]!;
  // It names the weather the game says comes next.
  expect(f.name.length, tag).toBeGreaterThan(2);
  expect(line.text, tag).toContain(f.name);
  expect(line.cutAcross, tag).toBe(false);
  expect(line.cutDown, tag).toBe(false);
  expect(line.onTop, tag).toBe(true);
  // Inside the card, and the card inside the screen.
  expect(line.rect[0]!).toBeGreaterThanOrEqual(f.card[0]! - 0.5);
  expect(line.rect[1]!).toBeGreaterThanOrEqual(f.card[1]! - 0.5);
  expect(line.rect[2]!).toBeLessThanOrEqual(f.card[2]! + 0.5);
  expect(line.rect[3]!).toBeLessThanOrEqual(f.card[3]! + 0.5);
  expect(f.card[0]!).toBeGreaterThanOrEqual(0);
  expect(f.card[1]!).toBeGreaterThanOrEqual(0);
  expect(f.card[2]!).toBeLessThanOrEqual(f.view[0]!);
  expect(f.card[3]!).toBeLessThanOrEqual(f.view[1]!);
  expect(f.spill, tag).toBeLessThanOrEqual(1);
  expect(f.hits, tag).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
  return line.text;
}

for (const lang of ['en', 'es'] as const) {
  test.describe(`real play at Larger text, landscape 667x375 (${lang})`, () => {
    test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
    test('the weather card says what comes next, turn after turn', async ({ page }) => {
      test.setTimeout(180_000);
      await boot(page, lang === 'en' ? DEV_URL : `${DEV_URL}?lang=${lang}`);
      await page.getByTestId('title-settings').click();
      await page.getByTestId('set-text-larger').click();
      await page.getByTestId('set-done').click();
      await page.getByTestId('start').click();
      await intoBattle(page);
      await page.evaluate(() => document.fonts.ready);
      await frames(page);
      await frames(page);
      expect(await page.evaluate(() => document.documentElement.dataset.swText)).toBe('130');
      const at = () =>
        page.evaluate(() => {
          const b = (window as unknown as Win).__sw.battle?.state().battle;
          return b ? { phase: b.phase, turn: b.turn } : { phase: 'gone', turn: 0 };
        });
      // Turn 1 of the first battle: a card is up and another follows.
      expect((await at()).phase).toBe('player');
      const seen = [await forecastShows(page, `01-forecast-larger-667x375-${lang}-t1`)];

      // On through the battle by the END TURN button, as long as the game has a next card to
      // name: the forecast holds on every turn, not only the first.
      for (let k = 0; k < 2; k++) {
        const before = await at();
        const end = page.locator('.sw-end__btn');
        if (!(await end.isVisible()) || !(await end.isEnabled())) break;
        await end.tap();
        await page.waitForTimeout(400);
        // A second tap confirms where the button asks ("End turn?" with moves left).
        const now = await at();
        if (now.turn === before.turn && now.phase === 'player' && (await end.isEnabled()))
          await end.tap().catch(() => {});
        const moved = await page
          .waitForFunction(
            (t) => {
              const sw = (window as unknown as Win).__sw.battle;
              const b = sw?.state().battle;
              if (!sw || !b) return true;
              if (sw.busy()) sw.skip();
              return !sw.busy() && b.phase === 'player' && b.turn > t;
            },
            before.turn,
            { timeout: 30_000 },
          )
          .then(() => true)
          .catch(() => false);
        if (!moved || (await at()).phase !== 'player') break;
        // The card flips to the new weather over 0.3 s.
        await page.waitForTimeout(450);
        await frames(page);
        const f = await forecast(page);
        if (!f.name) break;
        seen.push(await forecastShows(page, `01-forecast-larger-667x375-${lang}-t${k + 2}`));
      }
      test.info().annotations.push({ type: 'gap33a', description: seen.join(' | ') });
    });
  });
}

// ---- 2. Unit spacing ----------------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface SpaceProbe extends Probe {
  screenOf(x: number, y: number): { x: number; y: number };
  bodyOf(unit: string): Rect | null;
  pickAt(x: number, y: number): { kind: string; unit?: string; x?: number; y?: number } | null;
  selection(): { unit?: string } | null;
}

const G8 = Array.from({ length: 8 }, () => 'gggggggg').join('.');

/** A set board (dev route `?situation=1&rows=&units=`), a player past the tutorial. */
async function board(page: Page, units: string): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.clear();
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn', 'throwPick', 'throwAim'],
        finished: true,
      }),
    );
  });
  await boot(page, `${DEV_URL}?scene=battle&situation=1&seed=2&rows=${G8}&units=${units}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
  // The step aside eases in over a few tenths of a second.
  await page.waitForTimeout(900);
  await frames(page);
}

const BOARDS = {
  // Osric beside a raker in one board row, Wren beside one in a board column.
  pairs: 'osric:osric:2:2,R1:raker:3:2,wren:wren:5:4,R2:raker:5:5,hesper:hesper:0:7',
  // A corner of three, and a block of four.
  clusters:
    'osric:osric:1:2,R1:raker:2:2,wren:wren:2:3,hesper:hesper:5:4,R2:raker:6:4,R3:raker:5:5,R4:beetle:6:5',
} as const;
/**
 * The least centre-to-centre distance of two side-by-side units, in tile widths. Unmoved they
 * stand 0.5 apart; a pair alone steps to 0.77, and a packed group to 0.63 and draws smaller.
 */
const APART = { pairs: 0.74, clusters: 0.6 } as const;
/** The least clear space between their silhouettes, in tile widths. */
const CLEAR = { pairs: 0.15, clusters: 0.05 } as const;

interface Space {
  /** Side-by-side pairs seen, and their least centre distance and clear space (tile widths). */
  pairs: number;
  apart: number;
  clear: number;
  /** The furthest any body's centre sits from its own tile's centre, in tile widths. */
  off: number;
  /** Units whose own tile, or whose body, a tap does not resolve to. */
  mispicked: string[];
  /** Shown plates, and the most of another unit's body one covers. */
  plates: number;
  plate: number;
  eg: string;
}

/** Read the board as drawn: bodies, the gaps between side-by-side neighbours, taps and plates. */
function space(page: Page): Promise<Space> {
  return page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle as SpaceProbe;
    const units = b.state().battle!.units.filter((u) => u.hp > 0);
    const o = b.screenOf(0, 0);
    const e = b.screenOf(1, 0);
    // A tile is two of these wide on screen.
    const tile = 2 * Math.abs(e.x - o.x);
    const body = new Map<string, Rect>();
    for (const u of units) {
      const r = b.bodyOf(u.id);
      if (r && r.w > 0) body.set(u.id, r);
    }
    const out: Space = {
      pairs: 0,
      apart: 99,
      clear: 99,
      off: 0,
      mispicked: [],
      plates: 0,
      plate: 0,
      eg: '',
    };
    if (body.size !== units.length) out.mispicked.push('a unit has no body');
    for (const a of units) {
      const ra = body.get(a.id);
      if (!ra) continue;
      const ax = ra.x + ra.w / 2;
      const home = b.screenOf(a.x, a.y);
      out.off = Math.max(out.off, Math.abs(ax - home.x) / tile);
      // A tap on its tile, and one on its body's lower half, both name this unit's tile.
      for (const [px, py] of [
        [home.x, home.y],
        [ax, ra.y + ra.h * 0.7],
      ] as const) {
        const hit = b.pickAt(px, py);
        if (!hit || hit.x !== a.x || hit.y !== a.y) {
          out.mispicked.push(`${a.id}: ${JSON.stringify(hit)}`);
        }
      }
      for (const c of units) {
        const rc = body.get(c.id);
        if (!rc || a.id >= c.id || Math.abs(a.x - c.x) + Math.abs(a.y - c.y) !== 1) continue;
        const d = Math.abs(ax - (rc.x + rc.w / 2));
        // The box is as wide as the footprint's diagonal; a round body is as wide as its side.
        const clear = (d - (ra.w + rc.w) / 2 / Math.SQRT2) / tile;
        out.pairs++;
        out.apart = Math.min(out.apart, d / tile);
        if (clear < out.clear) {
          out.clear = clear;
          out.eg = `${a.id}-${c.id}`;
        }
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

for (const name of ['pairs', 'clusters'] as const) {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ] as const) {
    test.describe(`side-by-side units, ${name}, ${width}x${height}`, () => {
      test.use({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      });

      test('stand apart as separate bodies, on their own tiles, and taps find them', async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await board(page, BOARDS[name]);
        await snap(page, `02-${name}-${width}x${height}`);
        const r = await space(page);
        test.info().annotations.push({ type: 'gap33a', description: JSON.stringify(r) });
        if (DEBUG) console.log(JSON.stringify(r));
        expect(r.pairs).toBe(name === 'pairs' ? 2 : 6);
        expect(r.apart, r.eg).toBeGreaterThan(APART[name]);
        expect(r.clear, r.eg).toBeGreaterThan(CLEAR[name]);
        // Each still stands well inside its own tile (a tile is 1 wide; the step is under 0.2).
        expect(r.off).toBeLessThan(0.2);
        expect(r.mispicked).toEqual([]);

        // A real tap on Osric's body picks Osric, and the plates it brings up sit on no
        // neighbour's body.
        const at = await page.evaluate(() => {
          const b = (window as unknown as Win).__sw.battle as SpaceProbe;
          const q = b.bodyOf('osric')!;
          return { x: q.x + q.w / 2, y: q.y + q.h * 0.7 };
        });
        await page.touchscreen.tap(at.x, at.y);
        await page.waitForFunction(
          () =>
            ((window as unknown as Win).__sw.battle as SpaceProbe).selection()?.unit === 'osric',
        );
        await page.waitForTimeout(500);
        await frames(page);
        await snap(page, `03-${name}-${width}x${height}-osric-picked`);
        const picked = await space(page);
        if (DEBUG) console.log(JSON.stringify(picked));
        expect(picked.plates).toBeGreaterThan(0);
        expect(picked.plate).toBeLessThanOrEqual(0.45);
        expect(picked.apart, picked.eg).toBeGreaterThan(APART[name]);
      });
    });
  }
}
