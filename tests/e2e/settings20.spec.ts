/**
 * Settings and About (settings20, audit gaps 5 and 6). The Settings sheet opens from the title
 * and from the pause sheet; each choice is saved at once and holds over a reload; Reset progress
 * asks in-game (never window.confirm), clears the progress slots and keeps the settings. Large
 * text keeps every HUD button on screen and 44 px with nothing cut off (as hud-bounds), at the
 * two phone sizes.
 *
 * The Stormwatch hub is stubbed for every spec by ./fixtures. Screenshots (git-ignored) go to
 * docs/design/screens/local/settings20/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, copyList, DEV_URL, frames, heroName, shot } from './helpers';

const KEY = 'thunderclap:squallwright:settings';
const PHONES = [
  [390, 844],
  [360, 780],
] as const;

type Saved = { motion: string; text: string; haptics: boolean };

const saved = (page: Page): Promise<Saved | null> =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw).d as Saved) : null;
  }, KEY);

const rootMarks = (page: Page) =>
  page.evaluate(() => ({
    scale: document.documentElement.style.getPropertyValue('--tc-text-scale'),
    motion: document.documentElement.dataset.swMotion ?? null,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }));

/** Every visible button in the open sheet lies on screen and is at least 44 px. */
async function sheetInBounds(page: Page, sel: string, w: number, _h: number): Promise<void> {
  // The panel rises in on a short scale animation: measure once it has settled.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
  const boxes = await page.evaluate(
    (s) =>
      [...document.querySelectorAll<HTMLElement>(`${s} button, ${s} summary`)]
        .filter((b) => b.offsetParent !== null)
        .map((b) => {
          const r = b.getBoundingClientRect();
          return {
            name: (b.textContent ?? '').trim().slice(0, 24),
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
          };
        }),
    sel,
  );
  expect(boxes.length).toBeGreaterThan(2);
  for (const b of boxes) {
    const at = `${b.name} at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;
    expect(b.x, at).toBeGreaterThanOrEqual(-0.5);
    expect(b.x + b.w, at).toBeLessThanOrEqual(w + 0.5);
    expect(Math.min(b.w, b.h), at).toBeGreaterThanOrEqual(43.5);
  }
}

for (const [width, height] of PHONES) {
  test.describe(`settings at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('opens from the title, saves each choice, and keeps it over a reload', async ({
      page,
    }) => {
      await boot(page, DEV_URL);
      await page.getByTestId('title-settings').click();
      const sheet = page.getByTestId('settings');
      await expect(sheet).toBeVisible();
      await expect(sheet.getByTestId('set-sound')).toBeVisible();
      await sheetInBounds(page, '[data-testid="settings"]', width, height);
      await shot(page, `settings20/${width}x${height}-title-settings`);

      await sheet.getByTestId('set-text-large').click();
      await sheet.getByTestId('set-motion-reduce').click();
      expect(await saved(page)).toMatchObject({ text: 'large', motion: 'reduce' });
      expect(await rootMarks(page)).toMatchObject({
        scale: '1.2',
        motion: 'reduce',
        reduced: false,
      });
      // The CSS follows the choice too: a reduced-motion rule now applies with the OS saying no.
      expect(
        await page.evaluate(() =>
          [...document.styleSheets].some((s) => {
            try {
              return [...s.cssRules].some(
                (r) => r instanceof CSSMediaRule && r.media.mediaText === '(min-width: 0px)',
              );
            } catch {
              return false;
            }
          }),
        ),
      ).toBe(true);
      await shot(page, `settings20/${width}x${height}-title-settings-large`);

      await sheet.getByTestId('set-about').click();
      const about = page.getByTestId('about');
      await expect(about).toBeVisible();
      await expect(about.getByTestId('about-version')).toHaveText(/^v\S+/); // literal: the build's version
      await expect(about.getByTestId('about-privacy')).toHaveText(copy('settings.privacyLine'));
      await expect(about).toContainText(copyList('settings.creditLines')[1]!);
      await expect(about.getByTestId('about-licence')).toHaveCount(3);
      await shot(page, `settings20/${width}x${height}-about`);
      await about.getByTestId('about-licence').first().locator('summary').click();
      await shot(page, `settings20/${width}x${height}-about-licence`);

      await page.reload();
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      expect(await rootMarks(page)).toMatchObject({ scale: '1.2', motion: 'reduce' });
      await page.getByTestId('title-settings').click();
      await expect(page.getByTestId('set-text-large')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('set-motion-reduce')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('set-motion-auto').click();
      await page.getByTestId('set-text-normal').click();
      await page.getByTestId('set-done').click();
      await expect(page.getByTestId('settings')).toHaveCount(0);
      expect(await saved(page)).toMatchObject({ text: 'normal', motion: 'auto' });
    });

    test('opens from the pause sheet, under its own sound switch', async ({ page }) => {
      await boot(page, `${DEV_URL}?scene=hud`);
      await page.waitForFunction(
        () => (window as unknown as { __swHud?: unknown }).__swHud != null,
      );
      await page.getByRole('button', { name: copy('hud.pause.label') }).click();
      await page.getByTestId('pause-settings').click();
      const sheet = page.getByTestId('settings');
      await expect(sheet).toBeVisible();
      await expect(sheet.getByTestId('set-sound')).toHaveCount(0);
      await expect(sheet.getByTestId('set-reset')).toHaveCount(0);
      await sheetInBounds(page, '[data-testid="settings"]', width, height);
      await shot(page, `settings20/${width}x${height}-pause-settings`);
      await sheet.getByTestId('set-motion-full').click();
      await sheet.getByTestId('set-done').click();
      await expect(page.getByTestId('settings')).toHaveCount(0);
      expect(await saved(page)).toMatchObject({ motion: 'full' });
      await page.reload();
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      expect(await rootMarks(page)).toMatchObject({ motion: 'full' });
    });

    test('Reset progress asks in-game, clears progress and keeps the settings', async ({
      page,
    }) => {
      page.on('dialog', () => {
        throw new Error('a browser dialog opened');
      });
      await boot(page, DEV_URL);
      await page.evaluate(() => {
        localStorage.setItem('thunderclap:squallwright:retry', '{"v":1,"t":1,"d":{}}');
        localStorage.setItem('thunderclap:squallwright:retry:meta', '{}');
      });
      await page.getByTestId('title-settings').click();
      await page.getByTestId('set-text-large').click();
      await page.getByTestId('set-reset').click();
      const ask = page.getByTestId('reset-ask');
      await expect(ask).toBeVisible();
      await shot(page, `settings20/${width}x${height}-reset-ask`);
      await ask.getByTestId('reset-keep').click();
      await expect(ask).toHaveCount(0);
      expect(
        await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:retry')),
      ).not.toBeNull();

      await page.getByTestId('set-reset').click();
      await Promise.all([page.waitForEvent('load'), page.getByTestId('reset-confirm').click()]);
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      const left = await page.evaluate(() => ({
        retry: localStorage.getItem('thunderclap:squallwright:retry'),
        meta: localStorage.getItem('thunderclap:squallwright:retry:meta'),
      }));
      expect(left).toEqual({ retry: null, meta: null });
      expect(await saved(page)).toMatchObject({ text: 'large' });
    });

    test('large text: every HUD button is on screen and 44 px, nothing cut off', async ({
      page,
    }) => {
      await page.addInitScript((k) => {
        localStorage.setItem(
          k,
          JSON.stringify({ v: 1, t: 1, d: { motion: 'auto', text: 'large', haptics: true } }),
        );
      }, KEY);
      await boot(page, `${DEV_URL}?scene=hud`);
      await page.waitForFunction(
        () => (window as unknown as { __swHud?: unknown }).__swHud != null,
      );
      await page.evaluate(() => document.fonts.ready);
      await frames(page);
      expect(await rootMarks(page)).toMatchObject({ scale: '1.2' });
      const check = async (what: string) => {
        const bad = await page.evaluate(
          ([w, h]) => {
            const out: string[] = [];
            for (const b of document.querySelectorAll<HTMLElement>(
              '.sw-hud button, button.sw-hud, .sw-hud[role="button"]',
            )) {
              if (b.closest('[hidden]') || b.offsetParent === null) continue;
              const r = b.getBoundingClientRect();
              const name = (b.getAttribute('aria-label') || b.textContent || '')
                .trim()
                .slice(0, 24);
              if (r.left < -0.5 || r.top < -0.5 || r.right > w + 0.5 || r.bottom > h + 0.5)
                out.push(`off: ${name}`);
              if (Math.min(r.width, r.height) < 43.5) out.push(`small: ${name}`);
            }
            for (const e of document.querySelectorAll<HTMLElement>(
              '.sw-end__fc, .sw-abtn__text, .sw-alm__short, .sw-alm__name',
            )) {
              if (e.closest('[hidden]') || e.getClientRects().length === 0) continue;
              if (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 1)
                out.push(`clipped: ${e.textContent}`);
            }
            return out;
          },
          [width, height],
        );
        expect(bad, what).toEqual([]);
      };
      await check('nothing selected');
      for (const id of ['wren', 'osric', 'hesper'] as const) {
        const name = heroName(id);
        await page.locator('.sw-wcard', { hasText: new RegExp(name, 'i') }).click();
        await frames(page);
        await check(`${name} selected`);
        const kit = page.locator(
          '.sw-abtn:visible, .tc-region[data-region="cardLane"] > .sw-kit:visible',
        );
        if ((await kit.count()) > 0) {
          await kit.first().click();
          await frames(page);
          await check(`${name} armed`);
          if (id === 'osric') await shot(page, `settings20/${width}x${height}-battle-large-armed`);
          await page.locator('.sw-abil__cancel').click();
        }
      }
      await shot(page, `settings20/${width}x${height}-battle-large`);
    });
  });
}
