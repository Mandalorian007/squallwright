/**
 * The fallback lane (src/game/boot/): every phone gets the game or a clear screen.
 *
 *   - No `navigator.gpu`, an adapter that comes back null, and a device that is refused all end
 *     on the game's "Squallwright needs WebGPU" screen (production build), in the palette, with
 *     the visitor's platform first and 44 px buttons; never a blank canvas or a crash card.
 *   - A lost device rebuilds once by a reload (the run's save kept, Continue on the title), and
 *     a second loss soon after shows "The lights went out" (dev server: `__swBoot.loseDevice`,
 *     since Chromium cannot lose a device on demand).
 *   - A first load that stalls shows the "still loading" hint.
 */
import type { Page } from '@playwright/test';
import { allowErrors, DEVICE_LOST_MARKER, expect, test } from './fixtures';
import { boot, button, copy, DEV_URL, PREVIEW_URL, screen, shot } from './helpers';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';

/** Stubs applied before any page script runs. */
const STUBS = {
  noApi: () => {
    Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true });
  },
  nullAdapter: () => {
    GPU.prototype.requestAdapter = () => Promise.resolve(null);
  },
  noDevice: () => {
    GPUAdapter.prototype.requestDevice = () => Promise.reject(new Error('refused by the test'));
  },
} as const;

async function expectNoGpuScreen(page: Page, detail: string): Promise<void> {
  const card = page.locator('.sw-fallback .engine-msg__card');
  await expect(card).toBeVisible();
  await expect(screen(page, 'unsupported')).toBeAttached();
  await expect(page.getByRole('heading', { name: copy('boot.noGpu.heading') })).toBeVisible();
  await expect(card).toContainText(copy('boot.where.ios'));
  await expect(card).toContainText(copy('boot.where.android'));
  await expect(card).toContainText(copy('boot.details', { detail }));
  // One screen only: not the engine's under it, not the crash card, not the boot shell.
  await expect(page.locator('.engine-msg')).toHaveCount(1);
  await expect(page.getByText(copy('crash.heading'))).toHaveCount(0);
  await expect(page.locator('#sw-boot')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  const look = await page.evaluate(() => {
    const css = (sel: string) => getComputedStyle(document.querySelector(sel) as Element);
    return {
      card: css('.engine-msg__card').backgroundColor,
      heading: css('.engine-msg__heading').fontFamily,
      body: css('.engine-msg__body').fontFamily,
    };
  });
  // Stormlit storm-glass slate (harden5 P2.6; hud7 wave 7).
  expect(look.card).toBe('rgb(22, 38, 43)');
  expect(look.heading).toContain('Big Shoulders Display');
  expect(look.body).toContain('Instrument Sans');
  for (const name of [copy('boot.tryAgain'), copy('boot.copyLink')]) {
    const box = await button(page, name).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

test.describe('no WebGPU (production build)', () => {
  test('no navigator.gpu', async ({ page }) => {
    await page.addInitScript(STUBS.noApi);
    await page.goto(PREVIEW_URL);
    await expectNoGpuScreen(page, 'no-api');
    await shot(page, 'fallback/no-gpu-1280x720');
  });

  test('an adapter that comes back null', async ({ page }) => {
    await page.addInitScript(STUBS.nullAdapter);
    await page.goto(PREVIEW_URL);
    await expectNoGpuScreen(page, 'no-adapter');
  });

  test('a device that is refused', async ({ page }) => {
    await page.addInitScript(STUBS.noDevice);
    await page.goto(PREVIEW_URL);
    await expectNoGpuScreen(page, 'Error: refused by the test');
  });

  test('Try again reloads', async ({ page }) => {
    await page.addInitScript(STUBS.nullAdapter);
    await page.goto(PREVIEW_URL);
    await expect(screen(page, 'unsupported')).toBeAttached();
    const nav = page.waitForEvent('framenavigated');
    await button(page, copy('boot.tryAgain')).click();
    await nav;
    await expect(screen(page, 'unsupported')).toBeAttached();
  });
});

test.describe('no WebGPU on a phone in landscape', () => {
  test.use({ viewport: { width: 667, height: 375 }, userAgent: IPHONE, hasTouch: true });

  test('the iPhone line comes first and the card fits or scrolls', async ({ page }) => {
    await page.addInitScript(STUBS.noApi);
    await page.goto(PREVIEW_URL);
    await expect(screen(page, 'unsupported')).toBeAttached();
    const first = page.locator('.engine-msg__list li').first();
    await expect(first).toHaveText(copy('boot.where.ios'));
    // The buttons are reachable: scrolled into view inside the screen, never off the page.
    const tryAgain = button(page, copy('boot.tryAgain'));
    await tryAgain.scrollIntoViewIfNeeded();
    await expect(tryAgain).toBeInViewport();
    await shot(page, 'fallback/no-gpu-667x375');
  });
});

test.describe('device loss (dev server)', () => {
  const lose = (page: Page) =>
    page.evaluate(() =>
      (window as unknown as { __swBoot: { loseDevice(m?: string): void } }).__swBoot.loseDevice(
        'lost by the test',
      ),
    );

  test('rebuilds once with the run kept, then shows the screen', async ({ page }) => {
    await boot(page, DEV_URL);
    // A run is saved (a new run started).
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await button(page, new RegExp(`${copy('title.start')}|${copy('title.newRun')}`))
      .first()
      .click();
    // A new run opens on the region map (the run scene); its save is written from there.
    await expect(page.locator('#app[data-scene="run"], #app[data-scene="battle"]')).toBeAttached();
    const saved = () =>
      page.evaluate(() => localStorage.getItem('thunderclap:squallwright:run') !== null);
    await expect.poll(saved).toBe(true);

    // Every loss logs the marker first (gap33c: so a gate log tells this reload apart).
    const marks: string[] = [];
    page.on('console', (m) => {
      if (m.text().startsWith(DEVICE_LOST_MARKER)) marks.push(m.text());
    });

    // First loss: relight (a reload), and the title offers the run again.
    const nav = page.waitForEvent('framenavigated');
    await lose(page);
    await nav;
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(screen(page, 'title')).toBeAttached();
    expect(await saved()).toBe(true);
    await expect(page.getByTestId('continue')).toBeVisible();
    expect(marks).toEqual([`${DEVICE_LOST_MARKER} rebuilding by a page reload (lost by the test)`]);

    // Lost again at once: the screen stays, with Reload, and the run is still there.
    await lose(page);
    await expect(screen(page, 'lost')).toBeAttached();
    await expect(page.getByRole('heading', { name: copy('boot.lost.heading') })).toBeVisible();
    await expect(page.locator('.sw-fallback')).toContainText(copy('boot.lost.body'));
    await expect(page.locator('.engine-msg')).toHaveCount(1);
    const box = await button(page, 'Reload').boundingBox(); // literal: screens.ts's own label
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(await saved()).toBe(true);
    await expect.poll(() => marks.length).toBe(2);
    expect(marks[1]).toContain('lost again');
    await shot(page, 'fallback/lost-1280x720');
  });
});

test.describe('slow first load', () => {
  test('shows the still-loading hint while the game is on its way', async ({ page }) => {
    allowErrors(page, 'Failed to load');
    await page.clock.install();
    // Hold every script of the build: the boot shell is all there is.
    await page.route('**/assets/*.js', () => new Promise<void>(() => undefined));
    await page.goto(PREVIEW_URL, { waitUntil: 'commit' });
    const hint = page.getByText('Still loading.'); // literal: index.html's boot shell
    await expect(page.locator('#sw-boot')).toBeVisible();
    await expect(hint).toBeHidden();
    await page.clock.runFor(9000);
    await expect(hint).toBeVisible();
    await page.close();
  });
});
