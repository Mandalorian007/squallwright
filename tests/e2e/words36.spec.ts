/**
 * words36 (panel23k-a #4): on a landscape phone the Settings list runs past the sheet, so it
 * shows a "more below" cue (a fade and a ▼) until the list is scrolled to its end.
 * panel23k-b #2: a tap on a button half under the list's clip edge acts on that button; the list
 * does not scroll out from under the finger.
 *
 * The Stormwatch hub is stubbed for every spec by ./fixtures. Screenshots (git-ignored) go to
 * docs/design/screens/local/words36/.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, shot } from './helpers';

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

  /**
   * Opens Settings with Large text and waits for the sheet to stop moving. edge36: the sheet rises
   * 16px as it opens; a tap point measured mid-rise is 12px stale by the time the finger lands,
   * which put the tap under the list (9 runs in 10) and never reached the button.
   */
  const openLarge = async (page: Page) => {
    await boot(page, DEV_URL);
    await page.getByTestId('title-settings').click();
    const sheet = page.getByTestId('settings');
    await expect(sheet).toBeVisible();
    await animationsDone(page);
    await sheet.getByTestId('set-text-large').click();
    await expect(sheet.getByTestId('set-text-large')).toHaveAttribute('aria-pressed', 'true');
    await animationsDone(page);
    return { sheet, list: sheet.locator('.sw-set__list').first() };
  };

  /** Scrolls so the control's top 20px show above the list's bottom edge; gives the tap point. */
  const cutByEdge = async (page: Page, list: Locator, testid: string) => {
    const tap = await list.evaluate((l, id) => {
      const b = l.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
      const lr = l.getBoundingClientRect();
      l.scrollTop += b.getBoundingClientRect().top - (lr.bottom - 20);
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: lr.bottom - 8, top: r.top, btm: r.bottom, edge: lr.bottom };
    }, testid);
    // Cut by the edge: it starts above the edge and ends below it.
    expect(tap.top).toBeLessThan(tap.edge);
    expect(tap.btm).toBeGreaterThan(tap.edge);
    const hit = await page.evaluate(
      ({ x, y }) => (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.testid,
      tap,
    );
    expect(hit).toBe(testid);
    return tap;
  };

  test('a tap on a button cut by the list edge sets it, and the list stays put', async ({
    page,
  }) => {
    const { sheet, list } = await openLarge(page);
    const on = sheet.getByTestId('set-cb-on');
    await expect(sheet.getByTestId('set-cb-off')).toHaveAttribute('aria-pressed', 'true');
    const tap = await cutByEdge(page, list, 'set-cb-on');
    const before = await list.evaluate((l) => l.scrollTop);
    await page.touchscreen.tap(tap.x, tap.y);
    await expect(on).toHaveAttribute('aria-pressed', 'true');
    expect(await list.evaluate((l) => l.scrollTop)).toBe(before);
    await shot(page, 'words36/360x640-cb-edge-tap');
  });

  test('a tap on a difficulty level cut by the list edge sets it', async ({ page }) => {
    const { sheet, list } = await openLarge(page);
    const level = sheet.getByTestId('set-difficulty-tempest');
    await expect(level).toHaveAttribute('aria-pressed', 'false');
    const tap = await cutByEdge(page, list, 'set-difficulty-tempest');
    const before = await list.evaluate((l) => l.scrollTop);
    await page.touchscreen.tap(tap.x, tap.y);
    await expect(level).toHaveAttribute('aria-pressed', 'true');
    expect(await list.evaluate((l) => l.scrollTop)).toBe(before);
  });

  test('a tap still acts on its button, once, when the list moves under the finger', async ({
    page,
  }) => {
    const { sheet, list } = await openLarge(page);
    // The cold player's case: the list slides 33px between the finger landing and its click.
    await list.evaluate((l) => {
      const w = window as unknown as { __clicks: string[] };
      w.__clicks = [];
      l.addEventListener(
        'pointerdown',
        () => {
          l.scrollTop += l.scrollTop > 40 ? -33 : 33;
        },
        { once: true },
      );
      l.addEventListener('click', (e) => {
        w.__clicks.push((e.target as HTMLElement).dataset.testid ?? 'row');
      });
    });
    const tap = await cutByEdge(page, list, 'set-cb-on');
    await page.touchscreen.tap(tap.x, tap.y);
    await expect(sheet.getByTestId('set-cb-on')).toHaveAttribute('aria-pressed', 'true');
    expect(
      await page.evaluate(() => (window as unknown as { __clicks: string[] }).__clicks),
    ).toEqual(['set-cb-on']);

    // A switch shows a double action: Sound flips once per tap, and once per key press.
    const sound = sheet.getByTestId('set-sound');
    await list.evaluate((l) => l.scrollTo({ top: 40, behavior: 'instant' }));
    const was = await sound.getAttribute('aria-checked');
    const flipped = was === 'true' ? 'false' : 'true';
    await list.evaluate((l) => {
      l.addEventListener(
        'pointerdown',
        () => {
          l.scrollTop -= 33;
        },
        { once: true },
      );
    });
    const box = (await sound.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 6);
    await expect(sound).toHaveAttribute('aria-checked', flipped);
    await page.waitForTimeout(150);
    await expect(sound).toHaveAttribute('aria-checked', flipped);
    await sound.focus();
    await page.keyboard.press('Enter');
    await expect(sound).toHaveAttribute('aria-checked', was!);
    await page.keyboard.press('Space');
    await expect(sound).toHaveAttribute('aria-checked', flipped);
  });
});
