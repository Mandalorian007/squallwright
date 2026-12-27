/**
 * Production error resilience (crash20, src/game/crash/, controller/save.ts, index.html):
 *
 *   - a scene that throws (an uncaught error or an unhandled rejection from the game's own code)
 *     shows "Something went wrong" with "Your run is saved", Reload and Back to title; the run is
 *     still there to Continue (dev server: `__swCrash`, which throws from game code);
 *   - noise (a ResizeObserver loop notice, a script that is not the game's) shows nothing;
 *   - a stale deploy shows "New version available": the game's module 404ing before boot (the
 *     production build), and a failed dynamic import or Vite preload once the game is up;
 *   - a save that can't be used (garbage, an old version, a future version) is backed up, the
 *     title opens fresh with a gentle note, never a crash;
 *   - the hub answering 500, or not at all, changes nothing a player sees;
 *   - a load-time budget on the production build with the CPU slowed 4x.
 */
import type { Page } from '@playwright/test';
import { allowErrors, expect, HUB_ORIGIN, test } from './fixtures';
import { boot, button, copy, DEV_URL, PREVIEW_URL, screen, shot } from './helpers';

const RUN_KEY = 'thunderclap:squallwright:run';
const PHONE = { width: 390, height: 844 };

const crashCard = (page: Page) => page.locator('.engine-msg[data-fallback="crash"]');
const updateCard = (page: Page) => page.locator('.engine-msg[data-fallback="update"]');
const runSaved = (page: Page) =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return !!raw && (JSON.parse(raw) as { d?: { state?: unknown } }).d?.state != null;
  }, RUN_KEY);

/** A fresh player starts a run on the dev server, so a run save exists. */
async function startRun(page: Page): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => localStorage.removeItem('thunderclap:squallwright:run'));
  await page.reload();
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="run"], #app[data-scene="battle"]')).toBeAttached();
  await expect.poll(() => runSaved(page)).toBe(true);
}

test.describe('the crash screen (dev server)', () => {
  test.use({ viewport: PHONE });

  test('a scene’s uncaught error: run saved, Reload and Back to title, then Continue', async ({
    page,
  }) => {
    allowErrors(page, 'crash20 forced error');
    await startRun(page);
    await page.evaluate(() =>
      (window as unknown as { __swCrash: { throwError(): void } }).__swCrash.throwError(),
    );
    await expect(crashCard(page)).toBeVisible();
    await expect(screen(page, 'crash')).toBeAttached();
    await expect(page.getByRole('heading', { name: copy('crash.heading') })).toBeVisible();
    await expect(crashCard(page)).toContainText(copy('crash.saved'));
    await expect(crashCard(page)).toContainText('crash20 forced error'); // literal: the error the test throws
    // One card: never the engine's own under it.
    await expect(page.locator('.engine-msg')).toHaveCount(1);
    for (const name of [copy('crash.reload'), copy('crash.backToTitle')]) {
      const box = await button(page, name).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await shot(page, 'crash20/crash-390x844');
    expect(await runSaved(page)).toBe(true);

    await button(page, copy('crash.backToTitle')).click();
    await expect(screen(page, 'title')).toBeAttached();
    await expect(page.locator('.engine-msg')).toHaveCount(0);
    await expect(page.getByTestId('continue')).toBeVisible();
  });

  test('an unhandled rejection from game code shows it too; Reload resumes', async ({ page }) => {
    allowErrors(page, 'crash20 forced rejection');
    await startRun(page);
    await page.evaluate(() =>
      (window as unknown as { __swCrash: { reject(): void } }).__swCrash.reject(),
    );
    await expect(crashCard(page)).toBeVisible();
    const nav = page.waitForEvent('framenavigated');
    await button(page, copy('crash.reload')).click();
    await nav;
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(page.getByTestId('continue')).toBeVisible();
  });

  test('benign errors show nothing', async ({ page }) => {
    allowErrors(page, 'not the game', 'ResizeObserver', 'aborted');
    await boot(page, DEV_URL);
    await page.evaluate(() => {
      window.dispatchEvent(
        new ErrorEvent('error', {
          message: 'ResizeObserver loop completed with undelivered notifications.',
        }),
      );
      window.dispatchEvent(
        new ErrorEvent('error', {
          message: 'x is not defined',
          filename: 'chrome-extension://abcdefgh/content.js',
          error: new ReferenceError('x is not defined'),
        }),
      );
      // A rejection whose stack is the test's injected script, not the game's.
      void Promise.reject(new Error('not the game'));
      void Promise.reject(new DOMException('aborted', 'AbortError'));
    });
    await page.waitForTimeout(500); // sleep-ok: nothing should show; no state to wait on
    await expect(page.locator('.engine-msg')).toHaveCount(0);
    await expect(screen(page, 'title')).toBeAttached();
  });
});

test.describe('a stale deploy', () => {
  test.use({ viewport: PHONE });

  test('once the game is up, a failed dynamic import offers the new version', async ({ page }) => {
    allowErrors(page, 'Failed to load resource', 'dynamically imported module');
    await boot(page, DEV_URL);
    await page.evaluate(() => {
      void import(/* @vite-ignore */ `${location.origin}/assets/gone-1234.js`);
    });
    await expect(updateCard(page)).toBeVisible();
    await expect(page.getByRole('heading', { name: copy('crash.update.heading') })).toBeVisible();
    await expect(button(page, copy('crash.tapToReload'))).toBeVisible();
    await expect(page.getByText(copy('crash.heading'))).toHaveCount(0);
    await shot(page, 'crash20/update-ingame-390x844');
    const nav = page.waitForEvent('framenavigated');
    await button(page, copy('crash.tapToReload')).click();
    await nav;
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
  });

  test('Vite’s preload error offers it too', async ({ page }) => {
    await boot(page, DEV_URL);
    const prevented = await page.evaluate(() => {
      const ev = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await expect(updateCard(page)).toBeVisible();
  });

  test('before boot, the game’s module gone from the server: tap to reload, not a white page', async ({
    page,
  }) => {
    allowErrors(page, 'Failed to load resource', '404');
    await page.route('**/assets/index-*.js', (route) => route.fulfill({ status: 404, body: '' }));
    await page.goto(PREVIEW_URL);
    await expect(page.locator('#sw-boot')).toContainText('New version available'); // literal: index.html's pre-boot card
    const tap = page.getByRole('button', { name: 'Tap to reload' }); // literal: index.html
    await expect(tap).toBeVisible();
    await expect(screen(page, 'update')).toBeAttached();
    const box = await tap.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await shot(page, 'crash20/update-boot-390x844');
    // The new build is there now: the tap loads it.
    await page.unroute('**/assets/index-*.js');
    await tap.click();
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(screen(page, 'title')).toBeAttached();
  });
});

test.describe('a save the game cannot use (production build)', () => {
  test.use({ viewport: PHONE });
  const saves: [string, string][] = [
    ['garbage', '\u0000{{ this is not json'],
    ['an old version', JSON.stringify({ v: 1, t: 0, d: { version: 0, state: { version: 0 } } })],
    [
      'a future version',
      JSON.stringify({ v: 1, t: 0, d: { version: 7, state: { version: 7, run: {} } } }),
    ],
  ];
  for (const [name, raw] of saves) {
    test(`${name}: the title opens fresh with a note, and a backup is kept`, async ({ page }) => {
      await page.addInitScript(
        ([k, v]) => {
          // Only on the first load, so the note's "once" can be checked after a reload.
          if (!sessionStorage.getItem('crash20-staged')) {
            localStorage.setItem(k, v);
            sessionStorage.setItem('crash20-staged', '1');
          }
        },
        [RUN_KEY, raw] as const,
      );
      await boot(page, PREVIEW_URL);
      await expect(screen(page, 'title')).toBeAttached();
      await expect(page.locator('.engine-msg')).toHaveCount(0);
      const note = page.locator('.sw-save-notice');
      await expect(note).toBeVisible();
      await expect(note).toContainText(copy('system.lostSave'));
      await expect(page.getByTestId('continue')).toHaveCount(0);
      await expect(page.getByTestId('start')).toBeVisible();
      if (name === 'garbage') await shot(page, 'crash20/lost-save-390x844');
      // The engine keeps bytes it can't parse; the game keeps a payload it can't use.
      const backup = await page.evaluate(
        (k) => localStorage.getItem(`${k}:backup`) ?? localStorage.getItem(`${k}-backup`),
        RUN_KEY,
      );
      expect(backup).not.toBeNull();
      // Once only: a reload opens the title quietly.
      await page.reload();
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      await expect(page.locator('.sw-save-notice')).toHaveCount(0);
    });
  }
});

test.describe('the hub unreachable (production build)', () => {
  const cases: [string, Parameters<Page['route']>[1]][] = [
    [
      'answers 500',
      (route) =>
        route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          body: 'down',
        }),
    ],
    ['never answers (network abort)', (route) => route.abort('failed')],
  ];
  for (const [name, handler] of cases) {
    test(`the game plays on silently when the hub ${name}`, async ({ page, hub }) => {
      allowErrors(page, 'Failed to load resource', 'net::ERR_FAILED', 'CORS');
      // Newest route first: this answers the hub before the fixture's stub.
      await page.route((url) => url.origin === HUB_ORIGIN, handler);
      await boot(page, PREVIEW_URL);
      await expect(screen(page, 'title')).toBeAttached();
      await page.getByTestId('start').click();
      await expect(
        page.locator('#app[data-scene="run"], #app[data-scene="battle"]'),
      ).toBeAttached();
      await page.waitForTimeout(2500); // sleep-ok: the hub calls fail silently; nothing to wait on
      await expect(page.locator('.engine-msg')).toHaveCount(0);
      await expect(page.getByText(copy('crash.heading'))).toHaveCount(0);
      // The fixture's stub heard nothing: every hub call met the failure.
      expect(hub).toEqual([]);
    });
  }
});

test.describe('load budget (production build, CPU 4x slower)', () => {
  // Generous on purpose: a regression of several times shows, a busy machine does not. The
  // numbers seen (crash20, M-series Mac, headless, 4x): first paint ~170 ms, title ~1.3 s.
  const FIRST_PAINT_MS = 2500;
  const TITLE_MS = 12_000;

  test('first paint and time to title stay inside the budget', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(PHONE);
    await page.addInitScript(() => {
      const mark = () => {
        const app = document.getElementById('app');
        if (app?.dataset.ready === 'true') {
          (window as unknown as { __titleAt: number }).__titleAt = performance.now();
          return true;
        }
        return false;
      };
      const watch = () => {
        const app = document.getElementById('app');
        if (!app) return;
        new MutationObserver((_, obs) => {
          if (mark()) obs.disconnect();
        }).observe(app, { attributes: true, attributeFilter: ['data-ready'] });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
      else watch();
    });
    // On the game's origin first: a cross-origin navigation swaps the renderer process, and the
    // throttle would be lost with it. The manifest is small and not part of the boot.
    await page.goto(`${PREVIEW_URL}manifest.webmanifest`);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(PREVIEW_URL);
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
    const t = await page.evaluate(() => ({
      firstPaint: performance.getEntriesByName('first-paint')[0]?.startTime ?? -1,
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1,
      title: (window as unknown as { __titleAt?: number }).__titleAt ?? -1,
      domContentLoaded: performance.getEntriesByType('navigation')[0]
        ? (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)
            .domContentLoadedEventEnd
        : -1,
    }));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`crash20 load budget (4x CPU): ${JSON.stringify(t)}`);
    test.info().annotations.push({ type: 'load', description: JSON.stringify(t) });
    expect(t.firstPaint).toBeGreaterThan(0);
    expect(t.firstPaint).toBeLessThan(FIRST_PAINT_MS);
    expect(t.title).toBeGreaterThan(0);
    expect(t.title).toBeLessThan(TITLE_MS);
  });
});
