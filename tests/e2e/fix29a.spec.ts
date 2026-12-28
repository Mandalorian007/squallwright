/**
 * fix29a: the cold-player panel's (panel23e) HUD and result findings.
 *
 *  1. The bonus pill, once the bonus is earned or missed, paints only its own small box: never a
 *     green or red blob over "Turn X of Y" or the ★ row (its 44 px tap border stays clear).
 *  2. A Daily or replay win plays its beat (the "Town safe!" ribbon and the storm breaking) before
 *     the result card, and the card is the right one from its first paint (no campaign card
 *     first).
 *  3. A streak a missed day ended says so on the title, in English and Spanish.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to FIX29A_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, pastCalm, screen } from './helpers';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
  };
  __swOverflows(): unknown[];
  __fix29a?: { won: number; result: number; replay: boolean; daily: boolean; cont: boolean } | null;
}

interface RunWin {
  __sw: { keep(state: GameState): void; toTitle(): Promise<void> };
  __swRun: { jump(name: string): void; state(): GameState };
}

test.afterEach(() => setActiveLocale(null));

const SHOTS = process.env.FIX29A_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** A player past the tutorial, at a text size, with `slots` in the save. */
async function seeded(
  page: Page,
  url: string,
  slots: Record<string, unknown> = {},
  text: 'normal' | 'larger' = 'normal',
): Promise<void> {
  await boot(page, url);
  await page.evaluate(
    ({ slots, text }) => {
      localStorage.clear();
      const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
      localStorage.setItem(
        'thunderclap:squallwright:tutorial',
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
      );
      localStorage.setItem(
        'thunderclap:squallwright:settings',
        JSON.stringify({ v: 1, t: 1, d: { motion: 'auto', text, haptics: true } }),
      );
      for (const [slot, d] of Object.entries(slots))
        localStorage.setItem(`thunderclap:squallwright:${slot}`, env(d));
    },
    { slots, text },
  );
  await boot(page, url);
}

/** Deploy and wait for the player's first turn. */
async function toPlayerTurn(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (!b) return false;
      if (b.busy()) {
        b.skip();
        return false;
      }
      const s = b.state().battle;
      if (s?.phase === 'player' && b.legal().some((a) => a.type === 'move')) return true;
      if (s?.phase === 'deploy') {
        const a = b.legal()[0];
        if (a) b.dispatch(a);
      }
      return false;
    },
    undefined,
    { timeout: 60_000, polling: 100 },
  );
  await pastCalm(page);
}

type Box = { x: number; y: number; w: number; h: number };
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The pill's painted box (its background, as clipped) and the turn count's and stars' boxes. */
function pillBoxes(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element | null): Box | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden')
        return null;
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const pill = document.querySelector('[data-testid="bonus-chip"]');
    const b = box(pill);
    let painted: Box | null = null;
    if (pill && b) {
      const cs = getComputedStyle(pill);
      const n = (v: string) => Number.parseFloat(v) || 0;
      const clip = cs.backgroundClip;
      const l = clip === 'border-box' ? 0 : n(cs.borderLeftWidth);
      const r = clip === 'border-box' ? 0 : n(cs.borderRightWidth);
      const t = clip === 'border-box' ? 0 : n(cs.borderTopWidth);
      const bt = clip === 'border-box' ? 0 : n(cs.borderBottomWidth);
      painted = { x: b.x + l, y: b.y + t, w: b.w - l - r, h: b.h - t - bt };
    }
    return {
      state: (pill as HTMLElement | null)?.dataset.state ?? null,
      painted,
      // "Turn X of Y": its word and number ('.sw-turn__head' is display: contents off portrait).
      head: box(document.querySelector('.sw-turn__num')),
      word: box(document.querySelector('.sw-turn__word')),
      stars: box(document.querySelector('.sw-turn__stars')),
    };
  });
}

// 1. The bonus pill's painted box ---------------------------------------------------------------

// Desktop in English only: in Spanish a hero card there spills 3 px (".sw-wcard", "Guardiana de
// la escarcha"), a known overflow outside this fix that the page guard would fail on.
const PILL_VIEWS = [
  { vp: { width: 390, height: 844 }, text: 'normal' as const, langs: ['en', 'es'] as const },
  { vp: { width: 390, height: 844 }, text: 'larger' as const, langs: ['en', 'es'] as const },
  { vp: { width: 844, height: 390 }, text: 'normal' as const, langs: ['en', 'es'] as const },
  { vp: { width: 1280, height: 800 }, text: 'normal' as const, langs: ['en'] as const },
];

for (const { vp, text, langs } of PILL_VIEWS) {
  for (const lang of langs) {
    test.describe(`bonus pill at ${vp.width}x${vp.height}, ${text} text, ${lang}`, () => {
      test.use({ viewport: vp, isMobile: vp.width < 1000, hasTouch: vp.width < 1000 });

      test('earned or missed, it covers neither the turn count nor the stars', async ({ page }) => {
        test.setTimeout(90_000);
        if (lang === 'es') setActiveLocale('es');
        await seeded(
          page,
          `${DEV_URL}?scene=maps&map=sluice&hand=1${lang === 'es' ? '&lang=es' : ''}`,
          {},
          text,
        );
        await toPlayerTurn(page);
        for (const st of ['done', 'failed'] as const) {
          await page.evaluate((st) => {
            const b = (window as unknown as Win).__sw.battle!;
            const s = b.state().battle!;
            if (!s.bonus) return;
            const { failed: _f, done: _d, ...rest } = s.bonus;
            s.bonus = st === 'done' ? { ...rest, done: true } : { ...rest, failed: true };
            const mv = b.legal().find((a) => a.type === 'move');
            if (mv) b.dispatch(mv);
          }, st);
          await expect(page.getByTestId('bonus-chip')).toHaveAttribute('data-state', st);
          await page.waitForFunction(() => {
            const b = (window as unknown as Win).__sw.battle;
            if (b?.busy()) b.skip();
            return b?.busy() === false;
          });
          await frames(page);
          const m = await pillBoxes(page);
          expect(m.painted, st).not.toBeNull();
          expect(m.head, st).not.toBeNull();
          expect(overlap(m.painted!, m.head!), `${st}: pill over the turn count`).toBeLessThan(1);
          if (m.word)
            expect(overlap(m.painted!, m.word), `${st}: pill over "Turn"`).toBeLessThan(1);
          if (m.stars)
            expect(overlap(m.painted!, m.stars), `${st}: pill over the stars`).toBeLessThan(1);
          expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
          await snap(page, `pill-${st}-${lang}-${vp.width}x${vp.height}-${text}`);
        }
      });
    });
  }
}

// 2. The win's beat, then the right card -------------------------------------------------------

/** Watch for the first result card: when it came (after the win) and what it was at once. */
async function watchResult(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.__fix29a = null;
    let won = 0;
    const tick = () => {
      if (!won && w.__sw.battle?.state().battle?.phase === 'won') won = performance.now();
      if (!w.__fix29a) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const mo = new MutationObserver(() => {
      const r = document.querySelector('.sw-result');
      if (!r || w.__fix29a) return;
      w.__fix29a = {
        won,
        result: performance.now(),
        replay: r.hasAttribute('data-replay'),
        daily: !!document.querySelector('[data-testid="daily-card"]'),
        cont: !!r.querySelector('[data-testid="result-continue"]'),
      };
      mo.disconnect();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  });
}

/** Clear the shore with every goal met; the win then plays out with no skipping. */
async function clearShore(page: Page): Promise<void> {
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    s.stats.housesHit = 0;
    if (s.bonus) {
      const { failed: _failed, ...bonus } = s.bonus;
      s.bonus = { ...bonus, done: true };
    }
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
}

async function resultTiming(page: Page) {
  await expect(page.locator('.sw-banner[data-on]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sw-result')).toBeVisible({ timeout: 20_000 });
  const r = await page.evaluate(() => (window as unknown as Win).__fix29a);
  expect(r).not.toBeNull();
  expect(r!.won).toBeGreaterThan(0);
  return r!;
}

test.describe('the win beat before the result card', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a replay: the ribbon holds, then the replay card from its first paint', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await seeded(page, DEV_URL, { battles: { version: 1, best: { weir: 2 }, met: {} } });
    await page.getByTestId('battles').click();
    await page.getByTestId('battle-weir').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await toPlayerTurn(page);
    await watchResult(page);
    await clearShore(page);
    const r = await resultTiming(page);
    // The beat (0.5 s) and the hold (1.5 s): the card waits well past the last kill.
    expect(r.result - r.won).toBeGreaterThan(1500);
    expect(r.replay).toBe(true);
    expect(r.cont).toBe(false);
    await expect(page.getByTestId('replay-again')).toBeVisible();
    await snap(page, 'replay-result-390x844');
  });

  test('the Daily: the ribbon holds, then the Daily card from its first paint', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await seeded(page, DEV_URL);
    await page.getByTestId('daily').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await toPlayerTurn(page);
    await watchResult(page);
    await clearShore(page);
    const r = await resultTiming(page);
    expect(r.result - r.won).toBeGreaterThan(1500);
    expect(r.daily).toBe(true);
    // A missed or earned bonus, the stars agree with the battle's own (3 with every goal met).
    await expect(page.getByTestId('daily-stars')).toHaveAttribute('data-stars', '3');
    await snap(page, 'daily-result-390x844');
  });

  test('a tap skips the hold', async ({ page }) => {
    test.setTimeout(120_000);
    await seeded(page, DEV_URL);
    await page.getByTestId('daily').click();
    await toPlayerTurn(page);
    await watchResult(page);
    await clearShore(page);
    await expect(page.locator('.sw-banner[data-on]')).toBeVisible({ timeout: 20_000 });
    await page.waitForFunction(() => {
      const b = (window as unknown as Win).__sw.battle;
      return b?.state().battle?.phase === 'won' && !b.busy();
    });
    await page.mouse.click(195, 420);
    await expect(page.locator('.sw-result')).toBeVisible({ timeout: 1_000 });
  });
});

// 3. An ended streak ----------------------------------------------------------------------------

const day = (date: string) => ({
  attempts: 1,
  firstWon: true,
  best: {
    date,
    mapId: 'the-spit',
    won: true,
    reason: 'survived',
    turns: 5,
    turnLimit: 5,
    glass: 6,
    glassMax: 7,
    houses: 8,
    housesSaved: 8,
    kills: 5,
    wrightsDown: 0,
    turnLoss: [0, 0, 0, 0, 0],
  },
});

for (const lang of ['en', 'es'] as const) {
  test.describe(`an ended streak, ${lang}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('the title says the streak ended and to start a new one', async ({ page }) => {
      if (lang === 'es') setActiveLocale('es');
      // Played the 22nd to the 24th; the 25th and 26th missed.
      await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
      const dates = ['2026-12-22', '2026-12-23', '2026-12-24'];
      await seeded(page, lang === 'es' ? `${DEV_URL}?lang=es` : DEV_URL, {
        daily: { version: 1, days: Object.fromEntries(dates.map((d) => [d, day(d)])) },
      });
      const line = page.getByTestId('streak-ended');
      await expect(line).toHaveText(
        copy('hook.streak.ended', { days: copy('hook.streak.days', { n: 3 }) }),
      );
      await expect(page.getByTestId('title-streak')).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `title-streak-ended-${lang}-390x844`);
    });
  });
}

test.describe('the Spanish replay-the-Daily button', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('"↻ REPETIR BORRASCA #N" stays inside its button, with the streak flame', async ({
    page,
  }) => {
    setActiveLocale('es');
    await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
    const dates = ['2026-12-25', '2026-12-26', '2026-12-27'];
    // A saved run too, so Continue leads and the Daily shares its row with New run (the
    // half-width button the panel saw).
    await seeded(page, `${DEV_URL}?scene=run&seed=1&lang=es`, {
      daily: { version: 1, days: Object.fromEntries(dates.map((d) => [d, day(d)])) },
    });
    await page.waitForFunction(() => (window as unknown as RunWin).__swRun != null);
    await page.evaluate(async () => {
      const w = window as unknown as RunWin;
      w.__swRun.jump('chooseRegion');
      w.__sw.keep(w.__swRun.state());
      await w.__sw.toTitle();
    });
    await expect(page.getByTestId('continue')).toBeVisible();
    await expect(page.getByTestId('title-streak')).toBeVisible();
    await expect(page.locator('.sw-title__pair [data-testid="daily"]')).toBeVisible();
    const fits = await page.getByTestId('daily').evaluate((el) => ({
      sw: el.scrollWidth,
      cw: el.clientWidth,
      text: el.textContent ?? '',
    }));
    expect(fits.text).toMatch(/REPETIR|Repetir/);
    expect(fits.sw).toBeLessThanOrEqual(fits.cw + 1);
    expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    await snap(page, 'title-replay-daily-es-390x844');
  });
});
