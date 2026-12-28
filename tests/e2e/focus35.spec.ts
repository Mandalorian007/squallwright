/**
 * focus35 (panel23j-a #1, panel23j-b #1): closing a title panel gives focus back to the button
 * that opened it, for How to play, Settings, Battles and Records, whether the panel is closed with
 * Escape, with Enter on its Done button or with a tap. Before, focus fell to the game canvas every
 * time (the stack put it there while the title was still inert under the panel), and a keyboard
 * player's next Enter started battle 1. Enter on the canvas never starts a battle now.
 *
 * Real keys only (Tab, Enter, Escape), and each check reads `document.activeElement`.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, screen } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tid = (page: Page, id: string) => page.getByTestId(id);

/** The focused element's test id ('' for none), or its tag when it has none ("CANVAS", "BODY"). */
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return a?.dataset.testid ?? a?.tagName ?? '';
  });

/** A returning player: tutorial done and two battles won, so Battles and Records show. */
async function returning(page: Page): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    localStorage.clear();
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:battles',
      env({ version: 1, best: { weir: 2, millrace: 3 }, met: { weir: ['houses'] } }),
    );
  });
  await boot(page, DEV_URL);
  await expect(screen(page, 'title')).toBeAttached();
}

/** Tab until `id` has focus (at most `max` presses). */
async function tabTo(page: Page, id: string, max = 30): Promise<void> {
  for (let i = 0; i < max; i++) {
    if ((await focused(page)) === id) return;
    await page.keyboard.press('Tab');
  }
  expect(await focused(page)).toBe(id);
}

const PANELS = [
  { opener: 'how-to-play', panel: 'howto', done: 'howto-next' },
  { opener: 'title-settings', panel: 'settings', done: 'set-done' },
  { opener: 'battles', panel: 'battle-list', done: 'battle-list-done' },
  { opener: 'title-records', panel: 'records', done: 'records-done' },
] as const;

for (const p of PANELS) {
  test(`${p.opener}: Escape and Enter on Done give focus back to it`, async ({ page }) => {
    await returning(page);
    // Opened from the keyboard, closed with Escape.
    await tabTo(page, p.opener);
    await page.keyboard.press('Enter');
    await expect(tid(page, p.panel)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tid(page, p.panel)).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe(p.opener);

    // Opened again with Enter, closed with Enter on Done (reached with Tab).
    await page.keyboard.press('Enter');
    await expect(tid(page, p.panel)).toBeVisible();
    await tabTo(page, p.done, 60);
    await page.keyboard.press('Enter');
    await expect(tid(page, p.panel)).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe(p.opener);

    // The next Tab moves on through the title, never off to the canvas.
    await page.keyboard.press('Tab');
    expect(await focused(page)).not.toBe('CANVAS');
    // And no Enter here starts a battle: the title is still up.
    await expect(screen(page, 'title')).toBeAttached();
    await expect(screen(page, 'battle')).toHaveCount(0);
  });

  test(`${p.opener}: a tap on Done gives focus back to it`, async ({ page }) => {
    await returning(page);
    await tid(page, p.opener).tap();
    await expect(tid(page, p.panel)).toBeVisible();
    await tid(page, p.done).tap();
    await expect(tid(page, p.panel)).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe(p.opener);
  });
}

test('Enter on the canvas never starts a battle', async ({ page }) => {
  await returning(page);
  await tid(page, 'title-settings').focus();
  await page.keyboard.press('Enter');
  await expect(tid(page, 'settings')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => focused(page)).toBe('title-settings');
  // Focus the canvas the way a stray click would, then press Enter twice.
  await page.locator('canvas').first().focus();
  expect(await focused(page)).toBe('CANVAS');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  await expect(screen(page, 'title')).toBeAttached();
  await expect(screen(page, 'run')).toHaveCount(0);
  await expect(screen(page, 'battle')).toHaveCount(0);
});
