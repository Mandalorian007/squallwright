/**
 * polish31 (panel23g-b).
 *
 *  1. Larger text, upright: once the bonus goal is settled (★✓ or ☆) the pill is a compact mark
 *     and the weather card's "→ Next" forecast shows again, whole, inside the card.
 *  2. Spanish: every region header on the Battles list is Spanish (no English place name).
 *  3. The Hint's pin points at its tile (its tip on the tile's centre), portrait and landscape;
 *     the Hint's second tap picks the hero it names, and a tap on the pin is a tap on its tile.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to POLISH31_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import REGIONS_FILE from '../../src/content/data/regions.json' with { type: 'json' };
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copyPattern, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  hinted(): Action | null;
  screenOf(x: number, y: number): { x: number; y: number };
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}

test.afterEach(() => setActiveLocale(null));

/** The English region names (the base content, before any locale overlay). */
const REGIONS_EN = Object.values(REGIONS_FILE as unknown as Record<string, { name: string }>);

const SHOTS = process.env.POLISH31_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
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

async function prefs(page: Page, d: { text?: string; difficulty?: string }): Promise<void> {
  await page.addInitScript((set) => {
    const env = (v: unknown) => JSON.stringify({ v: 1, t: 1, d: v });
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      env({
        motion: 'auto',
        text: set.text ?? 'normal',
        haptics: true,
        ...(set.difficulty ? { difficulty: set.difficulty, seenPicker: true } : {}),
      }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  }, d);
}

for (const [width, height, lang] of [
  [390, 844, 'en'],
  [390, 844, 'es'],
  [360, 640, 'en'],
] as const) {
  for (const state of ['done', 'failed'] as const) {
    test.describe(`Larger text forecast, ${width}x${height} ${lang}, goal ${state}`, () => {
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
      test('the settled pill is compact and "→ Next" shows whole', async ({ page }) => {
        test.setTimeout(120_000);
        if (lang === 'es') setActiveLocale('es');
        await prefs(page, { text: 'larger' });
        await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=29&lang=${lang}`);
        await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
        await idle(page);
        // Pending: the pill carries its goal; the forecast gives way (fix30a).
        await expect(page.getByTestId('bonus-chip')).toHaveAttribute('data-state', 'pending');
        await page.evaluate((st) => {
          const b = (window as unknown as Win).__sw.battle!;
          const s = b.state().battle!;
          if (s.bonus) {
            const {
              failed: _f,
              done: _d,
              ...bonus
            } = s.bonus as typeof s.bonus & {
              failed?: boolean;
              done?: boolean;
            };
            s.bonus = st === 'done' ? { ...bonus, done: true } : { ...bonus, failed: true };
          }
          const m = b.legal().find((a) => a.type === 'move');
          if (m) b.dispatch(m);
        }, state);
        await idle(page);
        await expect(page.getByTestId('bonus-chip')).toHaveAttribute('data-state', state);
        const next = page.getByTestId('weather-next');
        await expect(next).toBeVisible();
        await snap(page, `01-forecast-${state}-${lang}-${width}x${height}`);
        const r = await page.evaluate(() => {
          const box = (s: string) =>
            document.querySelector<HTMLElement>(s)!.getBoundingClientRect();
          const n = document.querySelector<HTMLElement>('[data-testid="weather-next"]')!;
          const t = box('[data-testid="weather-next"]');
          const card = box('.sw-alm');
          const top = box('.tc-region[data-region="top"]');
          return {
            next: { l: t.left, r: t.right, t: t.top, b: t.bottom },
            card: { l: card.left, r: card.right, t: card.top, b: card.bottom },
            top: { t: top.top, b: top.bottom },
            cut: n.scrollWidth > n.clientWidth + 1,
          };
        });
        expect(r.cut).toBe(false);
        expect(r.next.l).toBeGreaterThanOrEqual(r.card.l - 0.5);
        expect(r.next.r).toBeLessThanOrEqual(r.card.r + 0.5);
        expect(r.next.t).toBeGreaterThanOrEqual(r.card.t - 0.5);
        expect(r.next.b).toBeLessThanOrEqual(r.card.b + 0.5);
        expect(r.card.b).toBeLessThanOrEqual(r.top.b + 0.5);
        expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      });
    });
  }
}

test.describe('Spanish Battles list', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('every region header is Spanish, none English', async ({ page }) => {
    test.setTimeout(120_000);
    setActiveLocale('es');
    await page.addInitScript(() => {
      const env = (d: unknown) => JSON.stringify({ v: 1, t: 1, d });
      localStorage.setItem(
        'thunderclap:squallwright:tutorial',
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
      );
      localStorage.setItem(
        'thunderclap:squallwright:battles',
        env({ version: 1, best: { millrace: 3 } }),
      );
    });
    await boot(page, `${DEV_URL}?lang=es`);
    await page.getByTestId('battles').click();
    await expect(page.getByTestId('battle-list')).toBeVisible();
    const heads = await page
      .locator('.sw-levels__rname')
      .evaluateAll((els) =>
        els.map((e) => ({ text: e.textContent ?? '', shown: (e as HTMLElement).innerText })),
      );
    const english = REGIONS_EN.flatMap((r) => [r.name, r.name.replace(/^The /, '')]).map((n) =>
      n.toLowerCase(),
    );
    // Every region with battles has a header.
    expect(heads.length).toBeGreaterThanOrEqual(3);
    for (const h of heads) {
      const words = `${h.text} ${h.shown}`.toLowerCase();
      for (const n of english) expect(words, `"${h.shown}" is English`).not.toContain(n);
      for (const w of ['the ', 'cliffs', 'fens', 'bay', 'reed', 'gale', 'rime', 'drowned'])
        expect(words, `"${h.shown}" has "${w}"`).not.toContain(w);
    }
    await snap(page, '02-es-battles-list');
  });
});

// ---- 3. the Hint's pin ---------------------------------------------------------------------

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

async function clearCards(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
}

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

/** Hint until the pin shows (the first tap may only ring the hero, flow15). */
async function hintToPin(page: Page): Promise<void> {
  const pin = page.getByTestId('hint-pin');
  const btn = page.locator('.sw-ctl__hint');
  const ring = copyPattern('hint.try', {}, { anchor: true });
  // daily31: with no safe way to the bonus the first tap says so ("…Hint plays safe.").
  const ringOut = copyPattern('hint.tryOut', {}, { anchor: true });
  // words36: the note that names the hero who can earn the ★.
  const ringOutBy = copyPattern('hint.tryOutBy', {}, { anchor: true });
  await btn.tap();
  await expect
    .poll(async () => {
      if (await pin.isVisible()) return true;
      const line = (await help(page).textContent()) ?? '';
      return ring.test(line) || ringOut.test(line) || ringOutBy.test(line);
    })
    .toBe(true);
  if (await pin.isVisible()) return;
  await btn.tap();
  await expect(pin).toBeVisible();
}

for (const [width, height] of [
  [844, 390],
  [390, 844],
] as const) {
  test.describe(`Hint pin, ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('the pin tip is on its tile, the Hint picks its hero, a tap on the pin is its tile', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await prefs(page, {});
      await boot(page, `${DEV_URL}?scene=battle&map=reedbeds&seed=2`);
      await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
      await clearCards(page);
      await endTurn(page); // the calm turn
      const pin = page.getByTestId('hint-pin');
      let taps = 0;
      for (let step = 0; step < 4 && taps < 3; step++) {
        await hintToPin(page);
        await page.waitForTimeout(150);
        const hinted = (await page.evaluate(() =>
          (window as unknown as Win).__sw.battle!.hinted(),
        )) as (Action & { unit: string; x: number; y: number }) | null;
        expect(hinted).not.toBeNull();
        if (!hinted || (hinted.type !== 'move' && hinted.type !== 'ability')) break;
        // The second Hint tap picks the hero it names (panel23g-a: "Tap Osric next.").
        const sel = await page.evaluate(() => (window as unknown as Win).__sw.battle!.selection());
        expect(sel.unit).toBe(hinted.unit);
        // Its tip touches the tile's centre (within the bob and a few px).
        const at = await page.evaluate(
          ([x, y]) => (window as unknown as Win).__sw.battle!.screenOf(x, y),
          [hinted.x, hinted.y] as const,
        );
        const box = (await pin.boundingBox())!;
        expect(Math.abs(box.x + box.width / 2 - at.x)).toBeLessThan(4);
        expect(Math.abs(box.y + box.height - at.y)).toBeLessThan(10);
        if (taps === 0) await snap(page, `03-hint-pin-${width}x${height}`);
        // A tap on the pin's middle (well above its tip) is a tap on the tile.
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.4);
        taps++;
        await idle(page);
        if (hinted.type === 'move') {
          await page.waitForFunction(
            ([u, x, y]) => {
              const b = (window as unknown as Win).__sw.battle!;
              const me = b.state().battle!.units.find((v) => v.id === u);
              return me?.x === x && me?.y === y;
            },
            [hinted.unit, hinted.x, hinted.y] as const,
          );
        } else {
          const armed = await page.evaluate(
            () => (window as unknown as Win).__sw.battle!.selection().armed,
          );
          expect(armed).toMatchObject({ type: 'ability', x: hinted.x, y: hinted.y });
          // Play it, so the next Hint names what comes after.
          await page.evaluate(() => {
            const b = (window as unknown as Win).__sw.battle!;
            const a = b.selection().armed;
            if (a) b.dispatch(a);
          });
          await idle(page);
        }
        await page.waitForFunction(() => (window as unknown as Win).__sw.battle!.hinted() === null);
      }
      expect(taps).toBeGreaterThan(0);
    });
  });
}

// ---- 4. a replay plays at the level set -----------------------------------------------------

test.describe('replay at Tempest', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a replay with Tempest set plays at Tempest, tag and all', async ({ page }) => {
    test.setTimeout(120_000);
    await prefs(page, { difficulty: 'tempest' });
    await page.addInitScript(() => {
      localStorage.setItem(
        'thunderclap:squallwright:battles',
        JSON.stringify({ v: 1, t: 1, d: { version: 1, best: { millrace: 3 } } }),
      );
    });
    await boot(page, DEV_URL);
    await page.getByTestId('battles').click();
    await page.getByTestId('battle-millrace').click();
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    expect(
      await page.evaluate(() => (window as unknown as Win).__sw.battle!.state().battle!.difficulty),
    ).toBe('tempest');
    await expect(page.getByTestId('level-tag')).toBeVisible();
    await snap(page, '04-replay-tempest');
  });
});

// ---- 6. the Gust card with Crosswind says all of it ------------------------------------------

for (const [width, height, lang] of [
  [390, 844, 'en'],
  [390, 844, 'es'],
  [360, 640, 'en'],
  [360, 640, 'es'],
] as const) {
  test.describe(`Gust card, ${width}x${height} ${lang}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('the Gust card with Crosswind is not cut', async ({ page }) => {
      test.setTimeout(120_000);
      if (lang === 'es') setActiveLocale('es');
      await prefs(page, {});
      await boot(
        page,
        `${DEV_URL}?scene=battle&map=reedbeds&seed=2${lang === 'es' ? '&lang=es' : ''}`,
      );
      await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
      await clearCards(page);
      await endTurn(page);
      await page.evaluate(() => {
        const s = (window as unknown as Win).__sw.battle!.state().battle!;
        if (!s.upgrades.includes('crosswind')) s.upgrades.push('crosswind');
      });
      await page.locator('.sw-wcard[data-wright="osric"]').first().tap();
      await idle(page);
      const line = page.locator('.tc-region[data-region="cardLane"] > .sw-kit .sw-kit__line');
      await expect(line).toBeVisible();
      await snap(page, `06-gust-card-${width}x${height}-${lang}`);
      const m = await line.evaluate((n) => ({
        text: n.textContent ?? '',
        sh: n.scrollHeight,
        ch: n.clientHeight,
      }));
      expect(m.text).toContain(lang === 'es' ? 'vecinos' : 'neighbours');
      expect(m.sh).toBeLessThanOrEqual(m.ch + 1);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    });
  });
}
