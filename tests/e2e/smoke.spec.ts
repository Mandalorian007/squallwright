/**
 * The boot shell end to end: the production build boots to the title and Start opens the battle;
 * the dev server's probe and routes work and the build's are inert; the build loads from a
 * sub-path, as GitHub Pages serves it; the title fits a landscape phone.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/foundation/.
 */
import { expect, test } from './fixtures';
import {
  boot,
  button,
  DEV_URL,
  frames,
  PREVIEW_URL,
  pickDifficulty,
  pixel,
  screen,
  shot,
  sw,
} from './helpers';

test.describe('production build', () => {
  test('boots to the title, and Start opens the battle', async ({ page }) => {
    await boot(page);
    await expect(screen(page, 'title')).toBeAttached();
    await expect(page.locator('#sw-boot')).toHaveCount(0);
    await expect(page.locator('#app')).toHaveAttribute('data-version', /^0\.0\.1\+\w+$/);
    await expect(page.getByRole('heading', { name: 'Squallwright' })).toBeVisible();
    await expect(page.getByText(/^v0\.0\.1\+/)).toBeVisible();
    // No probe in a build players get; the overflow check is in every build.
    expect(await page.evaluate(() => 'sw' in window || '__sw' in window)).toBe(false);
    expect(
      await page.evaluate(() => typeof (window as { __swOverflows?: unknown }).__swOverflows),
    ).toBe('function');

    // A first-timer's Start begins a new run in its first battle (clarity, critic C4); the region
    // map comes once the tutorial has been played.
    await button(page, 'Start').click();
    await pickDifficulty(page);
    await expect(screen(page, 'battle')).toBeAttached();
    await expect(page.getByTestId('title')).toHaveCount(0);
  });

  test('Enter starts too, once', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('Enter');
    // difficulty20: the level picker comes up with the saved level (Squall) focused; Enter takes it.
    await expect(page.getByTestId('difficulty-squall')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(screen(page, 'battle')).toBeAttached();
    await frames(page);
    await expect(screen(page, 'battle')).toHaveCount(1);
    await expect(page.getByTestId('title')).toHaveCount(0);
  });

  test('the bundled faces load, from the game origin', async ({ page }) => {
    const fonts: string[] = [];
    page.on('request', (r) => {
      if (r.resourceType() === 'font') fonts.push(new URL(r.url()).origin);
    });
    await boot(page);
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() => ({
      display: document.fonts.check("900 48px 'Big Shoulders Display'"),
      body: document.fonts.check("400 16px 'Instrument Sans'"),
      face: getComputedStyle(document.querySelector('.sw-title__name') as Element).fontFamily,
    }));
    expect(loaded.display).toBe(true);
    expect(loaded.body).toBe(true);
    expect(loaded.face).toContain('Big Shoulders Display');
    expect(fonts.length).toBeGreaterThan(0);
    expect(new Set(fonts)).toEqual(new Set([new URL(PREVIEW_URL).origin]));
  });

  test('dev routes are inert', async ({ page }) => {
    await boot(page, `${PREVIEW_URL}?scene=battle&seed=7&situation=3&nogpu`);
    await expect(screen(page, 'title')).toBeAttached();
    await expect(page.locator('.engine-msg')).toHaveCount(0);
  });

  test('loads from a sub-path (/squallwright/, as on GitHub Pages)', async ({ page }) => {
    const served: string[] = [];
    // The preview serves dist/ at the root; answer /squallwright/<x> with its /<x>, so only the
    // page's own relative URLs can make this work.
    await page.route('**/squallwright/**', async (route) => {
      const url = new URL(route.request().url());
      served.push(url.pathname);
      url.pathname = url.pathname.replace(/^\/squallwright\//, '/');
      await route.fulfill({ response: await route.fetch({ url: url.href }) });
    });
    const missed: string[] = [];
    page.on('response', (r) => {
      if (r.status() >= 400) missed.push(`${r.status()} ${r.url()}`);
    });
    await boot(page, `${PREVIEW_URL}squallwright/`);
    await expect(screen(page, 'title')).toBeAttached();
    expect(missed).toEqual([]);
    expect(served.some((p) => /^\/squallwright\/assets\/.+\.js$/.test(p))).toBe(true);
    expect(served.some((p) => /^\/squallwright\/assets\/.+\.woff2$/.test(p))).toBe(true);
  });
});

test.describe('dev server', () => {
  test('the probe sees the title, then the battle after Start', async ({ page }) => {
    await boot(page, DEV_URL);
    expect(await sw(page)).toMatchObject({ scene: 'title', ready: true });
    await button(page, 'Start').click();
    await pickDifficulty(page);
    await expect(screen(page, 'battle')).toBeAttached();
    expect((await sw(page)).scene).toBe('battle');
    await page.evaluate(() =>
      (window as unknown as { __sw: { toTitle(): Promise<void> } }).__sw.toTitle(),
    );
    expect((await sw(page)).scene).toBe('title');
  });

  test('?scene=battle, ?seed and ?situation reach the shell', async ({ page }) => {
    await boot(page, `${DEV_URL}?scene=battle&seed=7&situation=3`);
    await expect(screen(page, 'battle')).toBeAttached();
    const routes = await page.evaluate(
      () => (window as unknown as { __sw: { routes: unknown } }).__sw.routes,
    );
    expect(routes).toEqual({ scene: 'battle', seed: 7, situation: 3, noGpu: false });
  });

  test('?nogpu shows the unsupported screen in the palette, naming browsers', async ({ page }) => {
    await page.goto(`${DEV_URL}?nogpu`);
    const card = page.locator('.engine-msg__card');
    await expect(card).toBeVisible();
    await expect(screen(page, 'unsupported')).toBeAttached();
    await expect(card).toContainText(/Chrome|Edge|Safari/);
    const look = await page.evaluate(() => {
      const css = (sel: string) => getComputedStyle(document.querySelector(sel) as Element);
      return {
        card: css('.engine-msg__card').backgroundColor,
        heading: css('.engine-msg__heading').fontFamily,
      };
    });
    expect(look.card).toBe('rgb(22, 38, 43)');
    expect(look.heading).toContain('Big Shoulders Display');
    await shot(page, 'foundation/unsupported-1280x720');
  });
});

test.describe('fit', () => {
  for (const [w, h] of [
    [1280, 720],
    [667, 375],
  ] as const) {
    test(`the title fits ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await boot(page);
      const name = await page.getByRole('heading', { name: 'Squallwright' }).boundingBox();
      const start = await button(page, 'Start').boundingBox();
      expect(name && start).toBeTruthy();
      if (!name || !start) return;
      // Start is a comfortable touch target, and nothing runs off the screen (the overflow
      // guard in fixtures.ts checks every shell element too).
      expect(start.height).toBeGreaterThanOrEqual(44);
      expect(start.width).toBeGreaterThanOrEqual(44);
      expect(name.y).toBeGreaterThanOrEqual(0);
      expect(start.y + start.height).toBeLessThanOrEqual(h);
      // The field behind the title is the Storm Carnival twilight wash (D-032): dark enough
      // that the white logo and lines read on it at AA.
      await frames(page);
      const px = await pixel(page, 8, Math.round(h / 2));
      const lin = (v: number) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      const [r, g, b] = [1, 3, 5].map((i) => lin(Number.parseInt(px.slice(i, i + 2), 16))) as [
        number,
        number,
        number,
      ];
      const white = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
      expect(white, px).toBeGreaterThanOrEqual(4.5);
      await shot(page, `foundation/title-${w}x${h}`);
    });
  }
});
