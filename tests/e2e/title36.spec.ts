/**
 * title36 (panel23k-b): three faults a returning or Spanish player met.
 *
 *  1. The title's 🔥 streak badge (z-index 1) drew over every title panel: How to play, Settings,
 *     Records and Battles, at every size, for anyone with a daily streak. An open panel now sits
 *     above the title's decorations, and the page's own layout report (`__swOverflows`) names
 *     anything drawn over an open panel's card.
 *  2. 667x375, Spanish, Larger text: Move's second line was cut at its foot, and "Deshacer" and
 *     "Reiniciar turno" were set at 10-11 px. Every word on those buttons is 12 px or more now,
 *     and none spills its button (a word that can't fit at 12 px gives way: Move's second line
 *     goes, Undo and Restart show their icons).
 *  3. A language change reloads the page, and focus fell to the page itself. Settings comes back
 *     open with focus on the language just picked; closing it gives focus back to Settings.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to TITLE36_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, screen } from './helpers';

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

const SHOTS = process.env.TITLE36_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await frames(page);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Win).__swOverflows().map(String));

/** The focused element's test id, or its tag when it has none ("BODY"). */
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return a?.dataset.testid ?? a?.tagName ?? '';
  });

/** Past the tutorial, two battles won and a 3-day daily streak through today. */
async function returning(page: Page, url: string): Promise<void> {
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
  await boot(page, url);
  const dates = ['2026-12-25', '2026-12-26', '2026-12-27'];
  await page.evaluate((dates) => {
    localStorage.clear();
    sessionStorage.clear();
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
      env({ version: 1, best: { weir: 2, millrace: 3 }, met: { weir: ['houses'] } }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:daily',
      env({ version: 1, days: Object.fromEntries(dates.map((d) => [d, day(d)])) }),
    );
  }, dates);
  await boot(page, url);
  await expect(screen(page, 'title')).toBeAttached();
  await expect(page.getByTestId('title-streak')).toBeVisible();
  await settled(page);
}

const PANELS = [
  { opener: 'how-to-play', panel: 'howto' },
  { opener: 'title-settings', panel: 'settings' },
  { opener: 'battles', panel: 'battle-list' },
  { opener: 'title-records', panel: 'records' },
] as const;

/** Whether the streak badge's box and the open panel's card share any area. */
const badgeOverCard = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const b = document.querySelector('[data-testid="title-streak"]')!.getBoundingClientRect();
    const c = document.querySelector('.tc-panel')!.getBoundingClientRect();
    return b.left < c.right && c.left < b.right && b.top < c.bottom && c.top < b.bottom;
  });

/** What a hit test that sees the badge (pointer-events on) finds at its middle. */
const topAtBadge = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const badge = document.querySelector<HTMLElement>('[data-testid="title-streak"]')!;
    const r = badge.getBoundingClientRect();
    badge.style.pointerEvents = 'auto';
    const title = badge.closest<HTMLElement>('[inert]');
    title?.removeAttribute('inert');
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    badge.style.pointerEvents = '';
    title?.setAttribute('inert', '');
    if (!top) return 'none';
    if (badge.contains(top)) return 'badge';
    return top.closest('.tc-panel-host') ? 'panel' : 'other';
  });

for (const [width, height, lang] of [
  [390, 844, 'en'],
  [667, 375, 'es'],
] as const) {
  test.describe(`${width}x${height} ${lang}: the streak badge under every title panel`, () => {
    test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });

    test('no panel has the badge drawn over it', async ({ page }) => {
      test.setTimeout(120_000);
      await returning(page, `${DEV_URL}?lang=${lang}`);
      let overlapping = 0;
      for (const p of PANELS) {
        await page.getByTestId(p.opener).click();
        await expect(page.getByTestId(p.panel)).toBeVisible();
        await settled(page);
        await page.waitForTimeout(300);
        const over = (await overflows(page)).filter((o) => o.includes('drawn over panel'));
        expect(over, `${p.panel}: drawn over the panel`).toEqual([]);
        if (await badgeOverCard(page)) {
          overlapping++;
          // Where badge and card meet, the card is on top.
          expect(await topAtBadge(page), `${p.panel}: on top at the badge`).toBe('panel');
          // With the panel's old order (its host at z auto) the report names the badge here.
          const old = await page.evaluate(() => {
            const host = document.querySelector<HTMLElement>('.tc-panel-host')!;
            host.style.zIndex = 'auto';
            const out = (window as unknown as Win).__swOverflows().map(String);
            host.style.zIndex = '';
            return out;
          });
          expect(old.filter((o) => o.includes('drawn over panel')).join('\n')).toMatch(
            /^\[title-streak\]: drawn over panel/,
          );
        }
        await snap(page, `${p.panel}-${lang}-${width}x${height}`);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId(p.panel)).toHaveCount(0);
      }
      // The case is real: at this size the badge lies under at least one card.
      expect(overlapping, 'panels over the badge').toBeGreaterThan(0);
    });

    test('the layout report names a decoration drawn over a panel', async ({ page }) => {
      await returning(page, `${DEV_URL}?lang=${lang}`);
      await page.getByTestId('how-to-play').click();
      await expect(page.getByTestId('howto')).toBeVisible();
      await settled(page);
      expect((await overflows(page)).filter((o) => o.includes('drawn over panel'))).toEqual([]);
      await page.waitForTimeout(300);
      // A screen decoration lifted over the panel itself is named too.
      const lifted = await page.evaluate(() => {
        const card = document.querySelector('.tc-panel')!.getBoundingClientRect();
        const d = document.createElement('div');
        d.dataset.testid = 'title36-lift';
        d.textContent = '!';
        d.style.cssText = `position:fixed;left:${card.left + 10}px;top:${card.top + 10}px;width:30px;height:30px;background:red;z-index:50;pointer-events:none`;
        document.querySelector('.sw-title')!.append(d);
        const out = (window as unknown as Win).__swOverflows().map(String);
        d.remove();
        return out;
      });
      expect(lifted.some((o) => /\[title36-lift\]: drawn over panel/.test(o))).toBe(true);
    });
  });
}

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

/** Every shown word on the side column's buttons and on Move: its size, and whether it spills. */
const hudWords = (page: Page) =>
  page.evaluate(() => {
    const out: { who: string; px: number }[] = [];
    const spills: string[] = [];
    const btns = [
      ...document.querySelectorAll<HTMLElement>('.sw-ctl .sw-hb, .sw-abil__move'),
    ].filter((b) => b.getClientRects().length > 0);
    for (const b of btns) {
      const name = b.getAttribute('aria-label') ?? b.textContent ?? '';
      if (b.scrollHeight > b.clientHeight + 0.5 || b.scrollWidth > b.clientWidth + 0.5)
        spills.push(name);
      const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement!;
        if (!n.textContent?.trim() || el.getClientRects().length === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.opacity === '0' || el.closest('.sw-sr')) continue;
        out.push({ who: `${name}: ${n.textContent.trim()}`, px: Number.parseFloat(cs.fontSize) });
      }
    }
    return { words: out, spills, count: btns.length };
  });

test.describe('667x375 Spanish, Larger text: the battle buttons fit', () => {
  test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });

  test('every word on Undo, Restart, Hint and Move is 12 px or more and none spills', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await boot(page, `${DEV_URL}?lang=es`);
    await page.getByTestId('title-settings').click();
    await page.getByTestId('set-text-larger').click();
    await page.getByTestId('set-done').click();
    await expect(page.getByTestId('settings')).toHaveCount(0);
    await page.getByTestId('start').click();
    await intoBattle(page);

    const check = async (what: string) => {
      await settled(page);
      const { words, spills, count } = await hudWords(page);
      expect(count, what).toBeGreaterThanOrEqual(3);
      expect(spills, `${what}: spilled`).toEqual([]);
      for (const w of words) expect(w.px, `${what}: ${w.who}`).toBeGreaterThanOrEqual(11.95);
      expect(await overflows(page), what).toEqual([]);
      // Undo and Restart each show their word or their icon, and keep their names.
      const pair = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.sw-ctl .sw-hb:not(.sw-ctl__hint)')].map(
          (b) => {
            const words = b.querySelector<HTMLElement>('.sw-ctl__lines');
            const icon = b.querySelector<SVGElement>('svg');
            const shown = (e: Element | null) =>
              !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
            return {
              name: b.getAttribute('aria-label') ?? '',
              face: shown(words) || shown(icon),
            };
          },
        ),
      );
      expect(pair.length, what).toBe(2);
      for (const p of pair) {
        expect(p.name.length, what).toBeGreaterThan(0);
        expect(p.face, `${what}: ${p.name} shows a word or an icon`).toBe(true);
      }
    };
    await check('turn start');
    await snap(page, 'battle-es-667x375-larger');
    // A hero picked: Move and its second line ("Toca una casilla") are up.
    await page.locator('.sw-wcard').first().click();
    await expect(page.locator('.sw-abil__move')).toBeVisible();
    await check('a hero picked');
    await snap(page, 'battle-move-es-667x375-larger');
  });
});

test.describe('390x844: a language change keeps the player in Settings', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('focus lands on the language picked, and Escape gives it back to Settings', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await returning(page, DEV_URL);
    await page.getByTestId('title-settings').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('settings')).toBeVisible();
    await page.getByTestId('set-lang-es').focus();
    await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')]);
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(page.getByTestId('settings')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.locale)).toBe('es');
    await expect.poll(() => focused(page)).toBe('set-lang-es');
    await expect(page.getByTestId('set-lang-es')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings')).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe('title-settings');
    // Only once: a later visit to the title opens nothing by itself.
    await page.reload();
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(screen(page, 'title')).toBeAttached();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('settings')).toHaveCount(0);
  });
});
