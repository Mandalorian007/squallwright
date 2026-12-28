/**
 * fix26b (panel23d): Larger text reads at 15 px or more in the battle's capped chrome, with
 * nothing cut at 360x640 and 640x360 in English and Spanish; landscape shows the stars in reach,
 * the battle's name on its calm turn and a Tempest tag; the opening spawn words stay inside the
 * screen on every map.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL } from './helpers';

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
  __swOverflows?: () => unknown[];
}

const KEY = 'thunderclap:squallwright:settings';

test.afterEach(() => setActiveLocale(null));

async function withText(page: Page, text: 'larger' | 'normal'): Promise<void> {
  await page.addInitScript(
    ([k, t]) => {
      localStorage.setItem(
        k,
        JSON.stringify({
          v: 1,
          t: 1,
          d: { motion: 'auto', text: t, haptics: true, colourBlind: false },
        }),
      );
    },
    [KEY, text] as const,
  );
}

/** Opens a map's battle and taps past its intro card, still on the calm opening turn. */
async function openCalm(page: Page, map: string, lang: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=maps&map=${map}&hand=1&lang=${lang}`);
  await page.waitForFunction(
    () =>
      !!document.querySelector('.sw-intro__go') ||
      (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
  );
  const go = page.locator('.sw-intro__go');
  if (await go.isVisible()) await go.click();
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) {
      b.skip();
      return false;
    }
    return b.state().battle?.phase === 'player';
  });
}

const px = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const el = document.querySelector<HTMLElement>(s);
    return el?.getClientRects().length ? Number.parseFloat(getComputedStyle(el).fontSize) : null;
  }, sel);

for (const [width, height] of [
  [360, 640],
  [640, 360],
] as const) {
  for (const lang of ['en', 'es'] as const) {
    test.describe(`fix26b larger text ${lang} ${width}x${height}`, () => {
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
      test('the capped battle chrome reads at 15 px or more and nothing is cut', async ({
        page,
      }) => {
        test.setTimeout(120_000);
        setActiveLocale(lang);
        await withText(page, 'larger');
        await openCalm(page, 'reedbeds', lang);
        await expect(page.locator(':root')).toHaveAttribute('data-sw-text', '130');
        // es portrait keeps its weather card capped (its longer lines spill the bar at 15 px).
        const band = lang === 'en' || width > height ? ['.sw-alm__band'] : [];
        for (const sel of ['.sw-read', '.sw-turn__bonuslabel', ...band]) {
          const size = await px(page, sel);
          if (size !== null) expect(size, sel).toBeGreaterThanOrEqual(15);
        }
        expect(
          await page.evaluate(() => (window as unknown as Win).__swOverflows?.() ?? []),
        ).toEqual([]);
      });
    });
  }
}

test.describe('fix26b landscape turn slot', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('the stars in reach, the calm turn names the battle, and Tempest says so', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openCalm(page, 'reedbeds', 'en');
    await page.evaluate(() => {
      const w = (window as unknown as Win).__sw.battle!;
      const b = w.state().battle!;
      b.difficulty = 'tempest';
      b.calm = true;
      const m = w.legal().find((a) => a.type === 'move');
      if (m) w.dispatch(m);
    });
    await expect(page.locator('.sw-turn__stars')).toBeVisible();
    await expect(page.locator('.sw-turn__aim[data-name]')).toBeVisible();
    const tag = page.getByTestId('level-tag');
    await expect(tag).toBeVisible();
    await expect(tag).toHaveText(copy('difficulty.levels.tempest.name'));
  });
});

const MAPS = [
  'millrace',
  'sluice',
  'the-cut',
  'sea-wall',
  'needles',
  'hook-gully',
  'the-lip',
  'skating-pond',
];

for (const [width, height] of [
  [390, 844],
  [360, 640],
] as const) {
  test.describe(`fix26b spawn words ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('every opening spawn word sits inside the screen (es, the longer words)', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      setActiveLocale('es');
      const bad: string[] = [];
      for (const map of MAPS) {
        await openCalm(page, map, 'es');
        const out = await page.evaluate(() => {
          const W = innerWidth;
          const H = innerHeight;
          const o: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('.sw-bdg--spawn')) {
            if (el.hidden) continue;
            for (const s of el.querySelectorAll('span')) {
              const r = s.getBoundingClientRect();
              if (r.width && (r.left < 2 || r.right > W - 2 || r.top < 0 || r.bottom > H))
                o.push(`${s.textContent}@${Math.round(r.left)}-${Math.round(r.right)}`);
            }
          }
          return o;
        });
        if (out.length) bad.push(`${map}: ${out.join(', ')}`);
      }
      expect(bad).toEqual([]);
    });
  });
}
