/**
 * Offline play (the offline lane, src/game/offline/): the production build installs its service
 * worker on the first load, and from then on the title and a battle come up with no network.
 * The dev server never registers one.
 *
 * Runs against `vite preview` of dist/ (PREVIEW_URL), under the default config and its
 * machine-wide e2e lock.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, button, copy, DEV_URL, frames, screen } from './helpers';

/** Wait until this page's worker is installed and activated. */
async function workerActive(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const sw = reg.active;
    if (!sw) return 'none';
    if (sw.state !== 'activated') {
      await new Promise<void>((done) =>
        sw.addEventListener('statechange', () => sw.state === 'activated' && done()),
      );
    }
    return sw.state;
  });
}

test.describe('offline (production build)', () => {
  test('after one load, the title and a battle come up with no network', async ({
    page,
    context,
  }) => {
    await boot(page);
    expect(await workerActive(page)).toBe('activated');
    // The load that installed the worker is not served by it.
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();

    await context.setOffline(true);
    try {
      expect(await page.evaluate(() => navigator.onLine)).toBe(false);
      await page.reload();
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      await expect(screen(page, 'title')).toBeAttached();
      expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
      await expect(page.getByRole('heading', { name: 'Squallwright' })).toBeVisible(); // literal: the game's fixed name
      // The bundled faces came from the cache too.
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.fonts.check("900 48px 'Big Shoulders Display'")),
      ).toBe(true);

      // A first-timer's Start opens the first battle itself (clarity, critic C4).
      await button(page, copy('title.start')).click();
      await expect(screen(page, 'battle')).toBeAttached();
      await frames(page);
    } finally {
      await context.setOffline(false);
    }
  });

  test('iOS gets a 180 px PNG home-screen icon, built from the code-drawn one', async ({
    page,
  }) => {
    await boot(page);
    const href = await page
      .locator('link[rel="apple-touch-icon"]')
      .getAttribute('href', { timeout: 1000 });
    expect(href).toBe('./apple-touch-icon.png');
    const res = await page.request.get(new URL(href ?? '', page.url()).href);
    expect(res.ok()).toBe(true);
    expect(res.headers()['content-type']).toContain('image/png');
    const png = await res.body();
    expect([...png.subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(180);
    expect(png.readUInt32BE(20)).toBe(180);
  });
});

test.describe('dev server', () => {
  test('registers no service worker', async ({ page }) => {
    await boot(page, DEV_URL);
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          document.readyState === 'complete'
            ? setTimeout(done, 300)
            : addEventListener('load', () => setTimeout(done, 300)),
        ),
    );
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations())).toHaveLength(0);
    const sw = await page.request.get(`${DEV_URL}sw.js`);
    expect(await sw.text()).not.toContain('SW_CONFIG');
  });
});
