/**
 * Installable and shareable (pwa20):
 *   - the production build's manifest has what an install needs (name, short name, standalone,
 *     portrait, colours, a 192 and a 512 PNG and a maskable one), every icon it names is served
 *     as a PNG of the size it says, and the share card is served at 1200x630;
 *   - on a touch phone the title offers "Add to home screen" once the first battle is won, and
 *     once dismissed it never comes back (a reload and a fresh browser prompt included); iOS gets
 *     the Share-menu steps instead; a desktop never sees it;
 *   - sharing: on a touch phone with a share sheet the daily's button says Share and hands the
 *     sheet the game's URL; with no sheet, The End's button copies the result and the URL.
 *
 * The manifest checks run against `vite preview` of dist/ (PREVIEW_URL); the rest on the dev
 * server (DEV_URL), whose module graph lets a test mark a battle won.
 */
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, PREVIEW_URL } from './helpers';
import { storyNext } from './keys-b';

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A PNG's width and height, from its IHDR chunk. */
async function pngSize(request: APIRequestContext, url: string): Promise<[number, number]> {
  const res = await request.get(url);
  expect(res.status(), url).toBe(200);
  expect(res.headers()['content-type'], url).toContain('image/png');
  const body = await res.body();
  expect(body.subarray(1, 4).toString('latin1'), url).toBe('PNG');
  return [body.readUInt32BE(16), body.readUInt32BE(20)];
}

/** Mark a battle won, the way main.ts does when one ends, then open the title again. */
async function winThenTitle(page: Page): Promise<void> {
  await boot(page, DEV_URL);
  // The dev server serves the same module main.ts imports, so this is the game's own store.
  await page.evaluate(async (path) => {
    const m = (await import(path)) as { noteBattleWon(): void };
    m.noteBattleWon();
  }, '/src/game/install.ts');
  await boot(page, DEV_URL);
  await expect(page.getByTestId('title')).toBeVisible();
}

/** What Chrome fires when the page may be installed, with a prompt that records its use. */
function browserOffersInstall(page: Page): Promise<void> {
  return page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt(): Promise<void>;
      userChoice: Promise<{ outcome: string; platform: string }>;
    };
    e.prompt = () => {
      (window as unknown as { __prompted: number }).__prompted =
        ((window as unknown as { __prompted?: number }).__prompted ?? 0) + 1;
      return Promise.resolve();
    };
    e.userChoice = Promise.resolve({ outcome: 'dismissed', platform: '' });
    window.dispatchEvent(e);
  });
}

test.describe('manifest and icons (production build)', () => {
  test('the manifest has what an install needs, and every icon it names is served', async ({
    page,
    request,
  }) => {
    await boot(page);
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('./manifest.webmanifest');
    const url = new URL(href ?? '', PREVIEW_URL).href;
    const res = await request.get(url);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('manifest+json');
    const m = await res.json();
    expect(m.name).toBe('Squallwright');
    expect(m.short_name.length).toBeGreaterThan(0);
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    expect(m.display).toBe('standalone');
    expect(m.orientation).toBe('portrait');
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);

    const pngs = (
      m.icons as { src: string; sizes: string; type: string; purpose: string }[]
    ).filter((i) => i.type === 'image/png');
    expect(pngs.map((i) => `${i.sizes} ${i.purpose}`).sort()).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
    for (const icon of pngs) {
      const [w, h] = await pngSize(request, new URL(icon.src, url).href);
      expect(`${w}x${h}`).toBe(icon.sizes);
    }
    const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect(await pngSize(request, new URL(touch ?? '', PREVIEW_URL).href)).toEqual([180, 180]);

    // The share card the og:image tag names, on this build's own path.
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og).toMatch(/\/og-image\.png$/);
    expect(await pngSize(request, new URL('og-image.png', PREVIEW_URL).href)).toEqual([1200, 630]);
  });
});

test.describe('install hint on an Android phone', () => {
  test.use({ ...PHONE, userAgent: ANDROID });

  test('shows after a win, offers the prompt, and once dismissed stays gone', async ({ page }) => {
    // Before any win: nothing, even with the browser's prompt on offer.
    await boot(page, DEV_URL);
    await browserOffersInstall(page);
    await expect(page.getByTestId('title')).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);

    await winThenTitle(page);
    await browserOffersInstall(page);
    const chip = page.getByTestId('install-hint');
    await expect(chip).toBeVisible();
    await expect(chip).toHaveAttribute('data-hint', 'prompt');
    await expect(page.getByTestId('install-add')).toHaveText(copy('install.add'));

    await page.getByTestId('install-dismiss').click();
    await expect(chip).toHaveCount(0);

    // A reload and a fresh offer from the browser: still nothing.
    await boot(page, DEV_URL);
    await browserOffersInstall(page);
    await expect(page.getByTestId('title')).toBeVisible();
    // The offer is handled at once (install.ts listeners): two frames and the chip would be up.
    await frames(page);
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
  });

  test('Add opens the browser prompt once and the chip never returns', async ({ page }) => {
    await winThenTitle(page);
    await browserOffersInstall(page);
    await page.getByTestId('install-add').click();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted),
    ).toBe(1);

    await boot(page, DEV_URL);
    await browserOffersInstall(page);
    // The offer is handled at once (install.ts listeners): two frames and the chip would be up.
    await frames(page);
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
  });
});

test.describe('install hint on an iPhone', () => {
  test.use({ ...PHONE, userAgent: IOS });

  test('shows the Share-menu steps after a win, and dismissed stays gone', async ({ page }) => {
    await winThenTitle(page);
    const chip = page.getByTestId('install-hint');
    await expect(chip).toHaveAttribute('data-hint', 'ios');
    await expect(chip).toContainText(copy('install.ios.add'));
    // "Update ready · Restart" outranks it: the chip steps aside while that is up.
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.dataset.testid = 'update-ready';
      document.querySelector('[data-testid="title"]')?.append(b);
    });
    await expect(chip).toBeHidden();
    await page.evaluate(() => document.querySelector('[data-testid="update-ready"]')?.remove());
    await expect(chip).toBeVisible();
    await page.getByTestId('install-dismiss').click();
    await expect(chip).toHaveCount(0);
    await boot(page, DEV_URL);
    await expect(page.getByTestId('title')).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
  });
});

test('a desktop never sees the install hint', async ({ page }) => {
  await winThenTitle(page);
  await browserOffersInstall(page);
  // The offer is handled at once (install.ts listeners): two frames and the chip would be up.
  await frames(page);
  await expect(page.getByTestId('install-hint')).toHaveCount(0);
});

test.describe('sharing on a phone', () => {
  test.use({ ...PHONE, userAgent: ANDROID });

  test('the daily hands the share sheet its text and the game URL', async ({ page, context }) => {
    await context.addInitScript(() => {
      const w = window as unknown as { __shared: ShareData[] };
      w.__shared = [];
      Object.defineProperty(Navigator.prototype, 'share', {
        configurable: true,
        value: (data: ShareData) => {
          w.__shared.push(data);
          return Promise.resolve();
        },
      });
    });
    await boot(page, `${DEV_URL}?scene=daily&seed=2`);
    await page.getByTestId('daily-date').fill('2026-12-20');
    await page.getByTestId('daily-skip').click();
    const card = page.getByTestId('daily-card');
    await expect(card).toBeVisible();
    const text = (await page.getByTestId('daily-share').textContent()) ?? '';
    await expect(page.getByTestId('daily-copy')).toHaveText(copy('share.words.share'));
    await page.getByTestId('daily-copy').click();
    await expect(card.getByRole('status')).toHaveText(copy('share.words.shared'));
    const shared = await page.evaluate(
      () => (window as unknown as { __shared: ShareData[] }).__shared,
    );
    expect(shared).toHaveLength(1);
    expect(shared[0]?.text).toBe(text);
    expect(shared[0]?.url).toBe('https://mandalorian007.github.io/squallwright/');
  });

  test('with no share sheet, The End copies the result and the URL', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await context.addInitScript(() => {
      delete (Navigator.prototype as { share?: unknown }).share;
    });
    await boot(page, `${DEV_URL}?scene=story&id=ending&done=3`);
    const share = page.getByTestId('story-share');
    // Tap through the ending's lines to its end card.
    for (let i = 0; i < 30 && !(await share.isVisible()); i++) await storyNext(page);
    await expect(share).toHaveText(copy('story.share.copy'));
    await share.click();
    await expect(page.getByTestId('story-share-note')).toHaveText(copy('share.words.copied'));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${copy('story.share.text', { tally: '' })}\nhttps://mandalorian007.github.io/squallwright/`,
    );
    // The share button is not a tap on the card: the end card is still up.
    await expect(share).toBeVisible();
  });
});
