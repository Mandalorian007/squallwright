/**
 * The Daily Squall bench (`?scene=daily`, dev server): a day's squall plays to its end through
 * the controller with the bot, the result card shows the share text, Copy puts it (and the
 * game's URL) on the clipboard, and the result is kept for the date. A phone in both orientations.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/daily/.
 */
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, shot } from './helpers';
import { dailyBestOf } from './keys-a';

/** A copy line with each number hole as digits (turns reads "4/5"). */
const digits = (key: 'share.title' | 'share.stats'): string =>
  copyPattern(key).source.replaceAll('.+?', '\\d+(?:\\/\\d+)?');
const SHARE = new RegExp(
  `^${digits('share.title')}\\n\\d{4}-\\d{2}-\\d{2} · [A-Z][a-z]+ [a-z]+(?: [★☆]+)?\\n${digits('share.stats')}\\n[🟩🟧🟥⬛]+$`,
  'u',
);

for (const [width, height, name] of [
  [844, 390, 'landscape'],
  [390, 844, 'portrait'],
] as const) {
  test(`plays a squall and shares it (${name})`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height });
    await boot(page, `${DEV_URL}?scene=daily&seed=2`);
    await page.getByTestId('daily-date').fill('2026-12-20');
    await expect(page.getByTestId('daily-title')).toHaveText('Daily Squall #6'); // literal: the dev bench's own title
    await shot(page, `daily/${name}-setup`);

    await page.getByTestId('daily-skip').click();
    const card = page.getByTestId('daily-card');
    await expect(card).toBeVisible();
    const text = (await page.getByTestId('daily-share').textContent()) ?? '';
    expect(text).toMatch(SHARE);
    expect(text.length).toBeLessThan(200);

    await page.getByTestId('daily-copy').click();
    await expect(card.getByRole('status')).toHaveText(copy('daily.copied'));
    // pwa20: a copy carries the game's address on its own line after the result.
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${text}\nhttps://mandalorian007.github.io/squallwright/`,
    );
    await shot(page, `daily/${name}-result`);

    // The same date plays the same squall: the same text again.
    await card
      .getByRole('button', { name: 'Play again' }) // literal: the dev bench's own button
      .click();
    await page.getByTestId('daily-skip').click();
    await expect(page.getByTestId('daily-share')).toHaveText(text);
    await expect(page.getByTestId('daily-card')).toContainText(dailyBestOf(2));
  });
}
