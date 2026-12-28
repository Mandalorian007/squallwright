/**
 * words36 (panel23k-a #4): on a landscape phone the Settings list runs past the sheet, so it
 * shows a "more below" cue (a fade and a ▼) until the list is scrolled to its end.
 * panel23k-b #2: a tap on a button half under the list's clip edge acts on that button; the list
 * does not scroll out from under the finger.
 *
 * The Stormwatch hub is stubbed for every spec by ./fixtures. Screenshots (git-ignored) go to
 * docs/design/screens/local/words36/.
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL, shot } from './helpers';

test.describe('landscape Settings', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('shows a scroll cue that hides at the end of the list', async ({ page }) => {
    await boot(page, DEV_URL);
    await page.getByTestId('title-settings').click();
    const sheet = page.getByTestId('settings');
    await expect(sheet).toBeVisible();
    const list = sheet.locator('.sw-set__list').first();
    const fits = await list.evaluate((l) => l.scrollHeight <= l.clientHeight + 4);
    test.skip(fits, 'the list fits this sheet: no cue is needed');
    await expect(list).toHaveAttribute('data-more', '');
    const chevron = await list.evaluate((l) => getComputedStyle(l, '::after').content);
    expect(chevron).toContain('▼');
    await shot(page, 'words36/landscape-settings-more');
    await list.evaluate((l) => l.scrollTo({ top: l.scrollHeight, behavior: 'instant' }));
    await expect(list).not.toHaveAttribute('data-more');
    await shot(page, 'words36/landscape-settings-end');
    await list.evaluate((l) => l.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(list).toHaveAttribute('data-more', '');
  });
});

test.describe('portrait Settings', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('no cue when the whole list fits', async ({ page }) => {
    await boot(page, DEV_URL);
    await page.getByTestId('title-settings').click();
    const list = page.getByTestId('settings').locator('.sw-set__list').first();
    await expect(list).toBeVisible();
    const fits = await list.evaluate((l) => l.scrollHeight <= l.clientHeight + 4);
    if (fits) await expect(list).not.toHaveAttribute('data-more');
    else await expect(list).toHaveAttribute('data-more', '');
  });
});

test.describe('Settings at 360×640, larger text', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

  test('a tap on a button cut by the list edge sets it, and the list stays put', async ({
    page,
  }) => {
    await boot(page, DEV_URL);
    await page.getByTestId('title-settings').click();
    const sheet = page.getByTestId('settings');
    await sheet.getByTestId('set-text-large').click();
    const on = sheet.getByTestId('set-cb-on');
    await expect(sheet.getByTestId('set-cb-off')).toHaveAttribute('aria-pressed', 'true');
    const list = sheet.locator('.sw-set__list').first();
    // Scroll so "On" straddles the list's bottom edge: its top 20px show, the rest is clipped.
    const tap = await list.evaluate((l) => {
      const b = l.querySelector<HTMLElement>('[data-testid="set-cb-on"]')!;
      const lr = l.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      l.scrollTop += br.top - (lr.bottom - 20);
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: lr.bottom - 8, top: r.top, bottom: lr.bottom };
    });
    expect(tap.top).toBeLessThan(tap.bottom);
    const before = await list.evaluate((l) => l.scrollTop);
    const hit = await page.evaluate(
      ({ x, y }) => (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.testid,
      tap,
    );
    expect(hit).toBe('set-cb-on');
    await page.touchscreen.tap(tap.x, tap.y);
    await expect(on).toHaveAttribute('aria-pressed', 'true');
    expect(await list.evaluate((l) => l.scrollTop)).toBe(before);
    await shot(page, 'words36/360x640-cb-edge-tap');
  });
});
