/**
 * es37 (panel23l-b): what a Spanish player at Larger text met on a small phone.
 *
 *  1. 360x640: the Settings rows ran off the list ("Más gran", "Tempest"): every choice now sits
 *     inside the list, 44 px or more, and no row spills.
 *  2. 360x640: Battles list names broke mid-word ("Juncale / s", "La / Compue / rta"). Names break
 *     only between words now, and the page's layout report (`__swOverflows`) names a word cut
 *     across lines.
 *  4. 667x375: the hero cards' status words ("Listo", "Puede actuar", "Hecho") were 11 px; they
 *     are 12 px or more. The weather card's name fits whole ("HELA…" was cut).
 *  5. 667x375, a daily-only player (no run): the 🔥 streak badge sat on "#15" of the Daily button.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to ES37_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, screen } from './helpers';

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

const SHOTS = process.env.ES37_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
  await frames(page);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Win).__swOverflows().map(String));

const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });

/** Spanish, Larger text, picked in Settings the way a player does it; Settings left open. */
async function spanishLarger(page: Page): Promise<void> {
  await page.getByTestId('title-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('set-text-larger').click();
  await expect(page.getByTestId('set-text-larger')).toHaveAttribute('aria-pressed', 'true');
  await settled(page);
}

test.describe('360x640 Spanish, Larger text', () => {
  test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

  test('every Settings choice sits inside the list, and no row spills', async ({ page }) => {
    await boot(page, `${DEV_URL}?lang=es`);
    await spanishLarger(page);
    await snap(page, 'settings-es-360-larger');
    const report = await page.evaluate(() => {
      const list = document.querySelector('.sw-set__list')!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.sw-set__seg .sw-set__opt')].map((b) => {
        const r = b.getBoundingClientRect();
        return {
          id: b.dataset.testid ?? b.textContent ?? '',
          inside: r.left >= list.left - 0.5 && r.right <= list.right + 0.5,
          fits: b.scrollWidth <= b.clientWidth + 1,
          h: r.height,
          w: r.width,
        };
      });
    });
    expect(report.map((r) => r.id)).toEqual(
      expect.arrayContaining(['set-text-larger', 'set-difficulty-tempest']),
    );
    for (const r of report) {
      expect(r.inside, `${r.id} inside the list`).toBe(true);
      expect(r.fits, `${r.id} holds its words`).toBe(true);
      expect(r.h, `${r.id} height`).toBeGreaterThanOrEqual(44);
      expect(r.w, `${r.id} width`).toBeGreaterThanOrEqual(44);
    }
    // Scroll through the list: nothing anywhere in it spills or is clipped.
    const list = page.locator('.sw-set__list');
    for (const top of [0, 300, 600, 10_000]) {
      await list.evaluate((el, y) => el.scrollTo(0, y), top);
      await frames(page);
      expect(await overflows(page), `scrolled to ${top}`).toEqual([]);
    }
  });

  test('Battles list names break only between words', async ({ page }) => {
    await boot(page, `${DEV_URL}?lang=es`);
    await page.evaluate(
      ([tut, battles]) => {
        localStorage.setItem('thunderclap:squallwright:tutorial', tut);
        localStorage.setItem('thunderclap:squallwright:battles', battles);
      },
      [
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
        env({ version: 1, best: { weir: 2, millrace: 3, reedbeds: 1, sluice: 1 }, met: {} }),
      ],
    );
    await boot(page, `${DEV_URL}?lang=es`);
    await spanishLarger(page);
    await page.getByTestId('set-done').click();
    await expect(page.getByTestId('settings')).toHaveCount(0);
    await page.getByTestId('battles').click();
    await expect(page.getByTestId('battle-list')).toBeVisible();
    await settled(page);
    await snap(page, 'battles-es-360-larger');
    const list = page.locator('.sw-levels__list');
    for (const top of [0, 400, 800, 1200, 10_000]) {
      await list.evaluate((el, y) => el.scrollTo(0, y), top);
      await frames(page);
      expect(await overflows(page), `scrolled to ${top}`).toEqual([]);
    }
    // Every name is at least as wide as its longest word, and inside its row.
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sw-levels__row')].map((row) => {
        const name = row.querySelector<HTMLElement>('.sw-levels__name')!;
        const r = row.getBoundingClientRect();
        const n = name.getBoundingClientRect();
        return {
          id: row.dataset.testid ?? '',
          inside: n.left >= r.left - 0.5 && n.right <= r.right + 0.5,
          fits: name.scrollWidth <= name.clientWidth + 1,
        };
      }),
    );
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) {
      expect(r.inside, `${r.id} name inside its row`).toBe(true);
      expect(r.fits, `${r.id} name fits`).toBe(true);
    }
    // The report sees a word cut in two: the old narrow, break-anywhere name.
    const old = await page.evaluate(() => {
      const st = document.createElement('style');
      st.textContent =
        '.sw-levels__name { flex: 0 0 60px !important; min-width: 0 !important; overflow-wrap: anywhere !important; }';
      document.head.append(st);
      const out = (window as unknown as Win).__swOverflows().map(String);
      st.remove();
      return out;
    });
    expect(old.some((o) => /^\.sw-levels__name: breaks "/.test(o))).toBe(true);
  });
});

/** Through the set-out screens and any story card, as a player taps them, to a turn to play. */
async function intoBattle(page: Page): Promise<void> {
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
      const x = page.getByTestId(id);
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw?.battle;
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
  await settled(page);
}

test.describe('667x375 Spanish, Larger text', () => {
  test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });

  test('hero status words are 12 px or more, and every weather name fits its card', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await boot(page, `${DEV_URL}?lang=es`);
    await spanishLarger(page);
    await page.getByTestId('set-done').click();
    await expect(page.getByTestId('settings')).toHaveCount(0);
    await page.getByTestId('start').click();
    await intoBattle(page);
    await snap(page, 'battle-es-667-larger');

    const states = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sw-wcard__state')]
        .filter((e) => e.getClientRects().length > 0 && e.textContent?.trim())
        .map((e) => ({
          text: e.textContent!.trim(),
          px: Number.parseFloat(getComputedStyle(e).fontSize),
          cut: e.scrollWidth > e.clientWidth + 1,
        })),
    );
    expect(states.length).toBeGreaterThan(0);
    for (const s of states) {
      expect(s.px, `"${s.text}" size`).toBeGreaterThanOrEqual(11.95);
      expect(s.cut, `"${s.text}" cut`).toBe(false);
    }
    // The longest status words, set in the cards as the dock would: still whole.
    const words = ['Listo', 'Puede actuar', 'Hecho', 'Congelado', 'Caído', 'Apunta Ráfaga'];
    const cut = await page.evaluate((words) => {
      const out: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>('.sw-wcard__state')) {
        if (e.getClientRects().length === 0) continue;
        const was = e.textContent;
        for (const w of words) {
          e.textContent = w;
          if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) out.push(w);
        }
        e.textContent = was;
      }
      return out;
    }, words);
    expect(cut, 'status words cut').toEqual([]);

    // Every Spanish weather name, set in the card's name and fitted as the HUD fits it (a text-size
    // change refits the card): whole, no ellipsis, 12 px or more.
    for (const n of ['Lluvia', 'Viento', 'Helada', 'Borrasca']) {
      await page.evaluate((n) => {
        document.querySelector<HTMLElement>('.sw-alm__name')!.textContent = n;
        const root = document.documentElement;
        root.setAttribute('data-sw-text', root.getAttribute('data-sw-text') ?? '130');
      }, n);
      await frames(page);
      await frames(page);
      const w = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>('.sw-alm__name')!;
        return {
          px: Number.parseFloat(getComputedStyle(el).fontSize),
          cut: el.scrollWidth > el.clientWidth + 1,
          right: el.getBoundingClientRect().right,
          card: document.querySelector('.sw-alm')!.getBoundingClientRect().right,
        };
      });
      if (n === 'Borrasca') await snap(page, 'weather-borrasca-es-667-larger');
      expect(w.cut, `${n} cut`).toBe(false);
      expect(w.right, `${n} inside the card`).toBeLessThanOrEqual(w.card + 0.5);
      expect(w.px, `${n} size`).toBeGreaterThanOrEqual(11.95);
    }
    expect(await overflows(page)).toEqual([]);
  });

  test('a daily-only player: the streak badge keeps off the Daily button words', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
    await boot(page, `${DEV_URL}?lang=es`);
    const dates = ['2026-12-25', '2026-12-26', '2026-12-27'];
    await page.evaluate(
      ([dates, tut]) => {
        localStorage.clear();
        const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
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
        localStorage.setItem('thunderclap:squallwright:tutorial', tut as string);
        localStorage.setItem(
          'thunderclap:squallwright:daily',
          env({
            version: 1,
            days: Object.fromEntries((dates as string[]).map((d) => [d, day(d)])),
          }),
        );
      },
      [
        dates,
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
      ] as const,
    );
    await boot(page, `${DEV_URL}?lang=es`);
    await expect(screen(page, 'title')).toBeAttached();
    await spanishLarger(page);
    await page.getByTestId('set-done').click();
    await expect(page.getByTestId('settings')).toHaveCount(0);
    await expect(page.getByTestId('title-streak')).toBeVisible();
    await expect(page.getByTestId('continue')).toHaveCount(0);
    await settled(page);
    await snap(page, 'title-es-667-larger-daily-only');
    const hit = await page.evaluate(() => {
      const badge = document.querySelector('[data-testid="title-streak"]')!.getBoundingClientRect();
      const btn = document.querySelector('[data-testid="title-streak"]')!.parentElement!;
      const words: DOMRect[] = [];
      const walk = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n.parentElement?.closest('[data-testid="title-streak"]')) continue;
        if (!n.textContent?.trim()) continue;
        range.selectNodeContents(n);
        words.push(...range.getClientRects());
      }
      const over = words.filter(
        (r) =>
          r.width > 0 &&
          badge.left < r.right &&
          r.left < badge.right &&
          badge.top < r.bottom &&
          r.top < badge.bottom,
      );
      return {
        over: over.length,
        words: words.length,
        text: `${btn.textContent} badge ${badge.top.toFixed(1)}-${badge.bottom.toFixed(1)} x${badge.left.toFixed(1)}-${badge.right.toFixed(1)} words ${words.map((r) => `${r.top.toFixed(1)}-${r.bottom.toFixed(1)} x${r.left.toFixed(1)}-${r.right.toFixed(1)}`).join(' ')} pad ${getComputedStyle(btn).paddingTop} fs ${getComputedStyle(btn).fontSize}`,
      };
    });
    expect(hit.words, hit.text ?? '').toBeGreaterThan(0);
    expect(hit.over, `badge over "${hit.text}"`).toBe(0);
    expect(await overflows(page)).toEqual([]);
  });
});
