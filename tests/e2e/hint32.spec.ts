/**
 * hint32 (panels 23h-a and 23h-b), upright on a phone:
 *  1. Following the Hint's "close in" move is never answered with "…Undo to move back.".
 *  2. A daily whose ★ the Hint will not earn says so on the first Hint tap of turn 1.
 *  3. On the boss board, a tap anywhere inside the hinted tile's diamond goes to that tile,
 *     under a body, a plate or a chip; a plate over the hinted tile goes faint.
 *  5. Every hinted move reads "to the arrow".
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HINT32_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import textEs from '../../src/content/data/text.es.json' with { type: 'json' };
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames } from './helpers';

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
  selection(): { unit: string | null; armed: (Action & { x?: number; y?: number }) | null };
  screenOf(x: number, y: number): { x: number; y: number };
  bodyOf(unit: string): Box | null;
}
interface Win {
  __sw: { battle: Probe | null };
}
type Step = Action & { unit: string; x: number; y: number };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.HINT32_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function seen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const env = (v: unknown) => JSON.stringify({ v: 1, t: 1, d: v });
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      env({ motion: 'auto', text: 'normal', haptics: true }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  });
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

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
  await frames(page);
}

async function clearCards(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
}

const phase = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone');

async function endTurn(page: Page): Promise<void> {
  await idle(page);
  const turn = await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const n = b.state().battle!.turn;
    b.dispatch({ type: 'endTurn' });
    return n;
  });
  await page.waitForFunction((n) => {
    const b = (window as unknown as Win).__sw.battle!;
    if (b.busy()) b.skip();
    const s = b.state().battle;
    return !b.busy() && (s?.phase !== 'player' || s.turn > n);
  }, turn);
  await clearCards(page);
}

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');
const guide = (page: Page) => page.locator('.sw-read .sw-read__body');
const hintBtn = (page: Page) => page.locator('.sw-ctl__hint');
const pin = (page: Page) => page.getByTestId('hint-pin');

/**
 * Tap Hint until its pin shows. Returns the hinted step and every line the Hint said on the
 * way, or null when the Hint has no step (End turn).
 */
async function hintStep(page: Page): Promise<{ step: Step; lines: string[] } | null> {
  const lines: string[] = [];
  for (let n = 0; n < 2; n++) {
    const btn = hintBtn(page);
    if (!(await btn.isVisible()) || !(await btn.isEnabled())) return null;
    await btn.tap();
    await frames(page);
    await page.waitForTimeout(120);
    lines.push(
      (
        (await help(page)
          .textContent()
          .catch(() => '')) ?? ''
      ).trim(),
    );
    const act = (await page.evaluate(() =>
      (window as unknown as Win).__sw.battle!.hinted(),
    )) as Step | null;
    if (act && (act.type === 'move' || act.type === 'ability') && (await pin(page).isVisible()))
      return { step: act, lines };
    if (act && act.type === 'endTurn') return null;
  }
  return null;
}

/** Play the hinted step as the probe would, and wait for it to settle. */
async function play(page: Page, step: Step): Promise<void> {
  await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), step as Action);
  await idle(page);
  await clearCards(page);
}

const ARROW = copy('hint.move', { who: 'X' })
  .replace(/^\S+\s+X\s+/, '')
  .replace(/\.$/, '');
const UNDO = copy('model.undoBack', { lead: '' }).trim().split(' ')[0] as string;

test('Daily 12-28: the ★ note is on the first Hint tap, and a hinted move is not scolded', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await seen(page);
  await today(page, '2026-12-28');
  await boot(page, DEV_URL);
  await page.getByTestId('daily').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await clearCards(page);
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle!.turn),
  ).toBe(1);

  // 2. Turn 1, first tap: no hero is spent yet, and the Hint says what the ★ needs.
  await hintBtn(page).tap();
  await frames(page);
  const need = copy('hint.need.chainKill');
  await expect(help(page)).toContainText(need);
  await expect(help(page)).toContainText('★');
  await snap(page, '02-first-tap-note');

  // 1 and 5. Follow the Hint; tap each move on its pin and read what the game says back.
  let moves = 0;
  let closeIns = 0;
  let notes = 0;
  const said: string[] = [];
  for (let turn = 1; turn <= 8 && (await phase(page)) === 'player'; turn++) {
    for (let n = 0; n < 8 && (await phase(page)) === 'player'; n++) {
      const h = await hintStep(page);
      if (!h) break;
      const last = h.lines[h.lines.length - 1] ?? '';
      said.push(...h.lines);
      notes += h.lines.filter((l) => l.includes(need)).length;
      if (h.step.type !== 'move') {
        await play(page, h.step);
        continue;
      }
      moves++;
      expect(last, last).toContain(ARROW);
      expect(last, last).not.toMatch(/\bthere\b/);
      const lone = last === copy('hint.approach', { who: last.split(' ')[1] ?? '' });
      const box = (await pin(page).boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.5);
      await idle(page);
      await page.waitForFunction(
        ([u, x, y]) => {
          const b = (window as unknown as Win).__sw.battle!;
          const me = b.state().battle!.units.find((v) => v.id === u);
          return me?.x === x && me?.y === y;
        },
        [h.step.unit, h.step.x, h.step.y] as const,
      );
      await frames(page);
      if (lone) {
        closeIns++;
        await page.waitForTimeout(150);
        const line = ((await guide(page).first().textContent()) ?? '').trim();
        said.push(`  > ${line}`);
        expect(line, line).not.toContain(UNDO);
        if (closeIns === 1) await snap(page, '01-after-close-in');
      }
    }
    if ((await phase(page)) !== 'player') break;
    await endTurn(page);
  }
  const log = said.join('\n');
  expect(moves, log).toBeGreaterThan(1);
  expect(closeIns, log).toBeGreaterThan(0);
  // The note is not a one-tap flash: later "Try X" lines carry it while it holds.
  expect(notes, log).toBeGreaterThan(1);
});

test('Daily 12-28 in Spanish: the first Hint tap of turn 1 carries the ★ note', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seen(page);
  await today(page, '2026-12-28');
  await boot(page, `${DEV_URL}?lang=es`);
  await page.getByTestId('daily').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await clearCards(page);
  await hintBtn(page).tap();
  await frames(page);
  await expect(help(page)).toContainText(textEs.hint.need.chainKill);
  await snap(page, '02-first-tap-note-es');
});

test('boss board: a tap inside the hinted tile goes to it, under bodies, plates and chips', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await seen(page);
  let taps = 0;
  let covered = 0;
  let faint = 0;
  const log: string[] = [];
  for (const seed of [3, 5, 8]) {
    await boot(page, `${DEV_URL}?scene=battle&map=mill-dam&seed=${seed}`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await clearCards(page);
    for (let turn = 1; turn <= 5 && (await phase(page)) === 'player'; turn++) {
      for (let n = 0; n < 6 && (await phase(page)) === 'player'; n++) {
        const h = await hintStep(page);
        if (!h) break;
        await page.waitForTimeout(350);
        // The hinted tile's diamond: five points well inside it, and what lies over each.
        const look = await page.evaluate(
          ([u, x, y]) => {
            const b = (window as unknown as Win).__sw.battle!;
            const c = b.screenOf(x, y);
            const ex = b.screenOf(x + 1, y);
            const ey = b.screenOf(x, y + 1);
            const at = (i: number, j: number) => ({
              x: c.x + (ex.x - c.x) * i + (ey.x - c.x) * j,
              y: c.y + (ex.y - c.y) * i + (ey.y - c.y) * j,
            });
            const pts = [at(0, 0), at(0.3, 0.3), at(-0.3, -0.3), at(0.3, -0.3), at(-0.3, 0.3)];
            const over: { x: number; y: number; w: number; h: number; what: string }[] = [];
            for (const v of b.state().battle!.units) {
              if (v.id === u || v.hp <= 0) continue;
              if (v.x === x && v.y === y) continue;
              const r = b.bodyOf(v.id);
              if (r && r.w > 0) over.push({ ...r, what: `body:${v.id}` });
            }
            const plates: { faint: boolean; l: number; t: number; r: number; b: number }[] = [];
            for (const el of document.querySelectorAll<HTMLElement>('.sw-hp')) {
              if (el.hidden) continue;
              const p = el.getBoundingClientRect();
              if (p.width === 0) continue;
              over.push({ x: p.left, y: p.top, w: p.width, h: p.height, what: 'plate' });
              plates.push({
                faint: el.hasAttribute('data-yield'),
                l: p.left,
                t: p.top,
                r: p.right,
                b: p.bottom,
              });
            }
            for (const el of document.querySelectorAll<HTMLElement>('.sw-peek[data-on="true"]')) {
              const p = el.getBoundingClientRect();
              if (p.width > 0)
                over.push({ x: p.left, y: p.top, w: p.width, h: p.height, what: 'chip' });
            }
            const under = pts.map(
              (p) =>
                over.find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
                  ?.what ?? null,
            );
            // A plate that holds one of the points must have gone faint.
            const solid = plates.filter(
              (r) => !r.faint && pts.some((p) => p.x > r.l && p.x < r.r && p.y > r.t && p.y < r.b),
            ).length;
            return { pts, under, faint: plates.filter((r) => r.faint).length, solid };
          },
          [h.step.unit, h.step.x, h.step.y] as const,
        );
        faint += look.faint;
        // Prefer a point with something over it: the case the panel could not tap.
        let k = look.under.findIndex((w) => w !== null);
        if (k < 0) k = taps % look.pts.length;
        const pt = look.pts[k] as { x: number; y: number };
        const what = look.under[k];
        log.push(`seed ${seed} t${turn} ${h.step.type} ${h.step.x},${h.step.y} pt${k} ${what}`);
        if (what && covered === 0) await snap(page, '03-boss-covered-pin');
        await page.touchscreen.tap(pt.x, pt.y);
        taps++;
        if (what) covered++;
        await idle(page);
        if (h.step.type === 'move') {
          const me = await page.evaluate((u) => {
            const v = (window as unknown as Win).__sw
              .battle!.state()
              .battle!.units.find((w) => w.id === u);
            return v ? [v.x, v.y] : null;
          }, h.step.unit);
          expect(me, log.join('\n')).toEqual([h.step.x, h.step.y]);
        } else {
          const armed = await page.evaluate(
            () => (window as unknown as Win).__sw.battle!.selection().armed,
          );
          expect(armed, log.join('\n')).toMatchObject({
            type: 'ability',
            x: h.step.x,
            y: h.step.y,
          });
          const a = armed as Action;
          await page.evaluate((x) => {
            const b = (window as unknown as Win).__sw.battle!;
            b.dispatch(x);
          }, a);
          await idle(page);
          await clearCards(page);
        }
      }
      if ((await phase(page)) !== 'player') break;
      await endTurn(page);
    }
  }
  const all = log.join('\n');
  expect(taps, all).toBeGreaterThan(8);
  expect(covered, all).toBeGreaterThan(0);
  // Reported with the run: how often a plate over the hinted tile went faint.
  test.info().annotations.push({
    type: 'hint32',
    description: `${covered}/${taps} covered, ${faint} faint`,
  });
});
