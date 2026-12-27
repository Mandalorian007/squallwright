/**
 * The phone shell (D-012, D-014): at the three reference viewports, emulated as a touch phone,
 * the page never acts like a web page. No scroll, no zoom, no selection or callout; the canvas
 * fills the dynamic viewport at no more than 2 device px per CSS px; the safe-area insets reach
 * the CSS vars and the title; the manifest is served and linked; a tap starts the battle; and
 * game/mobile.ts reports the viewport and the page lifecycle.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/mobile-shell/.
 */
import { expect, test } from './fixtures';
import { boot, button, DEV_URL, frames, pickDifficulty, screen, shot } from './helpers';

const PHONES = [
  { name: 'landscape-844x390', width: 844, height: 390 },
  { name: 'landscape-667x375', width: 667, height: 375 },
  { name: 'portrait-390x844', width: 390, height: 844 },
] as const;

for (const phone of PHONES) {
  test.describe(`phone ${phone.name}`, () => {
    test.use({
      viewport: { width: phone.width, height: phone.height },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });

    test('the page holds still, and the canvas fills it', async ({ page }) => {
      await boot(page);
      await expect(screen(page, 'title')).toBeAttached();
      await frames(page);

      const page_ = await page.evaluate(() => {
        const el = document.scrollingElement ?? document.documentElement;
        window.scrollTo(0, 500);
        el.scrollTop = 500;
        el.scrollLeft = 500;
        const canvas = document.querySelector('#app canvas') as HTMLCanvasElement | null;
        const r = canvas?.getBoundingClientRect();
        const css = (e: Element) => getComputedStyle(e);
        const html = css(document.documentElement);
        const body = css(document.body);
        return {
          inner: { w: window.innerWidth, h: window.innerHeight },
          scroll: { x: window.scrollX, y: window.scrollY, top: el.scrollTop, left: el.scrollLeft },
          size: { w: el.scrollWidth, h: el.scrollHeight },
          scale: window.visualViewport?.scale ?? 1,
          canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
          backbuffer: canvas ? { w: canvas.width, h: canvas.height } : null,
          dpr: window.devicePixelRatio,
          canvasTouch: canvas ? css(canvas).touchAction : '',
          overscroll: [html.overscrollBehaviorY, body.overscrollBehaviorY],
          select: [body.userSelect || body.webkitUserSelect],
          tapHighlight: body.getPropertyValue('-webkit-tap-highlight-color'),
        };
      });

      expect(page_.inner).toEqual({ w: phone.width, h: phone.height });
      expect(page_.scale).toBe(1);
      // Nothing to scroll, and an attempt moves nothing.
      expect(page_.size.w).toBeLessThanOrEqual(phone.width);
      expect(page_.size.h).toBeLessThanOrEqual(phone.height);
      expect(page_.scroll).toEqual({ x: 0, y: 0, top: 0, left: 0 });
      // The canvas is the whole screen.
      expect(page_.canvas).toEqual({ x: 0, y: 0, w: phone.width, h: phone.height });
      // A 3x phone gets a 2x backbuffer (D-012 performance, game/engine.ts maxDpr).
      expect(page_.dpr).toBe(3);
      expect(page_.backbuffer?.w).toBeLessThanOrEqual(phone.width * 2);
      expect(page_.backbuffer?.h).toBeLessThanOrEqual(phone.height * 2);
      expect(page_.backbuffer?.w).toBeGreaterThanOrEqual(phone.width);
      // No pull-to-refresh, selection, callout or tap flash.
      expect(page_.canvasTouch).toBe('none');
      expect(page_.overscroll).toEqual(['none', 'none']);
      expect(page_.select).toEqual(['none']);
      expect(page_.tapHighlight).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);

      // The title fits, with a 44 px Start.
      const start = await button(page, 'Start').boundingBox();
      expect(start).toBeTruthy();
      if (start) {
        expect(start.height).toBeGreaterThanOrEqual(44);
        expect(start.y + start.height).toBeLessThanOrEqual(phone.height);
        expect(start.x + start.width).toBeLessThanOrEqual(phone.width);
      }
      await shot(page, `mobile-shell/title-${phone.name}`);
    });

    test('a double tap does not zoom, and a tap on Start opens the battle', async ({ page }) => {
      await boot(page);
      // The name lets taps through to the canvas: double-tap the screen where it is.
      const box = await page.getByRole('heading', { name: 'Squallwright' }).boundingBox();
      if (!box) throw new Error('no title name');
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
      await frames(page);
      expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
      expect(await page.evaluate(() => (window.getSelection()?.toString() ?? '').length)).toBe(0);
      // A long press brings up no menu (Android sends it as contextmenu).
      const menu = await page.evaluate(() => {
        const canvas = document.querySelector('#app canvas') as Element;
        const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        canvas.dispatchEvent(e);
        return e.defaultPrevented;
      });
      expect(menu).toBe(true);
      // A first-timer's Start opens the first battle itself (clarity, critic C4).
      await button(page, 'Start').tap();
      await pickDifficulty(page);
      await expect(screen(page, 'battle')).toBeAttached();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  });
}

test.describe('safe areas, manifest and hooks', () => {
  test.use({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });

  test('a notch inset reaches the CSS vars and pads the title', async ({ page }) => {
    await boot(page);
    // The engine's emulation hook stands in for a notch on the left (landscape iPhone).
    const read = await page.evaluate(() => {
      document.documentElement.style.setProperty('--tc-safe-left', '47px');
      document.documentElement.style.setProperty('--tc-safe-bottom', '21px');
      const root = getComputedStyle(document.documentElement);
      const title = getComputedStyle(document.querySelector('.sw-title') as Element);
      const version = getComputedStyle(document.querySelector('.sw-title__version') as Element);
      return {
        left: root.getPropertyValue('--sw-safe-left').trim(),
        top: root.getPropertyValue('--sw-safe-top').trim(),
        padLeft: title.paddingLeft,
        versionBottom: version.bottom,
      };
    });
    expect(read.left).toContain('47px');
    expect(read.top).toMatch(/env\(safe-area-inset-top|0px/);
    expect(read.padLeft).toBe('47px');
    expect(read.versionBottom).toBe('21px');
    await shot(page, 'mobile-shell/title-notch-844x390');
  });

  test('the manifest is linked and served, fullscreen in the palette', async ({ page }) => {
    await boot(page);
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('./manifest.webmanifest');
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
      'content',
      'yes',
    );
    const res = await page.request.get(new URL(href ?? '', page.url()).href);
    expect(res.ok()).toBe(true);
    const m = (await res.json()) as {
      display: string;
      display_override: string[];
      theme_color: string;
      start_url: string;
      icons: { src: string }[];
    };
    // D-063: standalone, with fullscreen asked for first through display_override.
    expect(m.display).toBe('standalone');
    expect(m.display_override[0]).toBe('fullscreen');
    expect(m.theme_color).toBe('#0c1819');
    expect(m.start_url).toBe('./');
    expect(m.icons.some((i) => i.src.startsWith('data:image/svg+xml,'))).toBe(true);
  });

  test('the dev server serves the manifest too', async ({ page }) => {
    const res = await page.request.get(`${DEV_URL}manifest.webmanifest`);
    expect(res.ok()).toBe(true);
    const m = (await res.json()) as { display: string; display_override: string[] };
    expect(m.display).toBe('standalone');
    expect(m.display_override[0]).toBe('fullscreen');
  });

  test('game/mobile.ts reports the viewport, rotation and the page lifecycle', async ({ page }) => {
    await boot(page, DEV_URL);
    const before = await page.evaluate(async () => {
      // The module as the dev server serves it (it is not wired into the boot yet).
      const path = '/src/game/mobile.ts';
      const m = (await import(/* @vite-ignore */ path)) as typeof import('../../src/game/mobile');
      const w = window as unknown as { __mobileLog: string[] };
      w.__mobileLog = [];
      m.onResize((v) => w.__mobileLog.push(`resize:${v.orientation}:${v.width}x${v.height}`));
      m.onBackground(() => w.__mobileLog.push('background'));
      m.onForeground(() => w.__mobileLog.push('foreground'));
      m.keepSaved({ flush: () => w.__mobileLog.push('flush') });
      return { ...m.viewport(), insets: { ...m.viewport().insets } };
    });
    expect(before).toEqual({
      width: 844,
      height: 390,
      orientation: 'landscape',
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    // Rotate to portrait.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __mobileLog: string[] }).__mobileLog))
      .toContain('resize:portrait:390x844');

    // Put the phone down: the page is paged out, then comes back.
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    const log = await page.evaluate(
      () => (window as unknown as { __mobileLog: string[] }).__mobileLog,
    );
    expect(log.filter((e) => !e.startsWith('resize'))).toEqual([
      'background',
      'flush',
      'foreground',
    ]);
  });
});
