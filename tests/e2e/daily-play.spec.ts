/**
 * The Daily Squall in the real game (integrate lane, D-014, D-023): the title's "Daily Squall #N"
 * opens today's squall in the battle scene, the bot (`?bot=1`) plays it to its end, the daily
 * card shows on the HUD's result panel with every control on screen, the run save is left alone,
 * "Play it again" replays the same squall, and Continue goes back to the title. Phone landscape
 * and portrait. Also: the title's three ways in, and "Replay the tutorial".
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/integrate/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, pastCalm, shot, skipPlaybackUntil } from './helpers';
import { DAILY_TITLE, dailyBestOf } from './keys-a';

type Win = { __sw: { battle: { state(): { battle: { phase: string } | null } } | null } };

const RUN_SLOT = 'thunderclap:squallwright:run';

const DAILY = DAILY_TITLE;
const BEST_OF_2 = dailyBestOf(2);

/** Every visible control in the result panel sits inside the viewport, at 44 px or more. */
async function reachable(page: Page, width: number, height: number): Promise<void> {
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-result button')]
      .filter((b) => !b.hidden && b.offsetParent !== null)
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { name: b.textContent, x: r.x, y: r.y, w: r.width, h: r.height };
      }),
  );
  expect(boxes.map((b) => b.name)).toEqual([
    copy('daily.share'),
    copy('daily.retry'),
    copy('words.go.continue'),
  ]);
  for (const b of boxes) {
    expect(b.h, b.name ?? '').toBeGreaterThanOrEqual(44);
    expect(b.w, b.name ?? '').toBeGreaterThanOrEqual(44);
    expect(b.x, b.name ?? '').toBeGreaterThanOrEqual(0);
    expect(b.y, b.name ?? '').toBeGreaterThanOrEqual(0);
    expect(b.x + b.w, b.name ?? '').toBeLessThanOrEqual(width);
    expect(b.y + b.h, b.name ?? '').toBeLessThanOrEqual(height);
  }
}

for (const [width, height, name] of [
  [844, 390, 'landscape'],
  [390, 844, 'portrait'],
] as const) {
  test(`the title's Daily Squall plays to the result card (${name})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    await boot(page, `${DEV_URL}?bot=1`);
    const daily = page.getByTestId('daily');
    await expect(daily).toHaveText(DAILY);
    await daily.click();
    await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
    // The battle says it is the Daily Squall (launch1), on the weather card's label (a tab on
    // phones, where the skin hides the label itself).
    await expect(page.getByTestId('daily-tag')).toBeVisible();
    await expect(page.getByTestId('daily-tag')).toHaveAttribute('aria-label', DAILY);
    // Never the first region's maps: a run's battle 1 and the tutorial are drawn there.
    const region = await page.evaluate(
      () =>
        (
          window as unknown as { __sw: { battle: { state(): { battle: { mapId: string } } } } }
        ).__sw.battle.state().battle.mapId,
    );
    expect(['millrace', 'reedbeds', 'sluice', 'the-cut', 'weir']).not.toContain(region);

    const card = page.getByTestId('daily-card');
    await skipPlaybackUntil(page, '[data-testid="daily-card"]', { timeout: 220_000 });
    await expect(card).toBeVisible({ timeout: 220_000 });
    const phase = await page.evaluate(
      () => (window as unknown as Win).__sw.battle?.state().battle?.phase,
    );
    expect(['won', 'lost']).toContain(phase);
    const text = (await page.getByTestId('daily-share').textContent()) ?? '';
    expect(text.split('\n')[0]).toMatch(copyPattern('share.title', {}, { anchor: true }));
    await reachable(page, width, height);
    // One closing message (launch1), and since hook28 it is the streak's: the day count, what
    // tomorrow makes it and what a missed day costs.
    await expect(card.locator('.swdc__streak')).toHaveCount(1);
    await expect(page.getByTestId('daily-comeback')).toHaveAttribute('data-days', '1');
    await expect(page.getByTestId('daily-comeback')).toContainText(
      copy('hook.streak.comeBack', { n: 2 }),
    );
    await expect(page.locator('.sw-daily__note')).toHaveCount(0);
    await expect(page.getByTestId('daily-legend')).toBeVisible();
    // A squall is never saved into the run slot (PD-D5).
    expect(await page.evaluate((k) => localStorage.getItem(k), RUN_SLOT)).toBeNull();
    await shot(page, `integrate/daily-${name}-result`);

    // Play it again: the same squall, and the card then counts two tries.
    await card.getByRole('button', { name: copy('daily.retry') }).click();
    await skipPlaybackUntil(page, '[data-testid="daily-card"]', {
      text: BEST_OF_2,
      timeout: 220_000,
    });
    await expect(page.getByTestId('daily-card')).toBeVisible({ timeout: 220_000 });
    await expect(page.getByTestId('daily-card')).toContainText(BEST_OF_2);
    // Same squall (number and date); the card keeps the better of the two tries, so the
    // result lines may differ when the replay does better.
    const again = (await page.getByTestId('daily-share').textContent()) ?? '';
    expect(again.split('\n')[0]).toBe(text.split('\n')[0]);
    expect(again.split('\n')[1]?.split(' · ')[0]).toBe(text.split('\n')[1]?.split(' · ')[0]);
    // fix23a: the card shows the day's best; the title's mark follows whether it was won.
    const bestWon = await page
      .locator('[data-testid="daily-card"] .swdc__title')
      .getAttribute('data-won');

    await page
      .locator('.sw-result')
      .getByRole('button', { name: copy('words.go.continue') })
      .click();
    await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
    // Played today: the title says so, and still offers it again.
    await expect(page.getByTestId('daily')).toHaveAttribute('data-played', 'true');
    await expect(page.getByTestId('daily')).toHaveText(copyPattern('title.replayDaily'));
    // fix23a (panel23 P7): a lost day never shows the won tick.
    await expect(page.getByTestId('daily')).toHaveAttribute('data-won', bestWon ?? 'false');
  });
}

test.describe('the title (844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test('Continue, New run and the Daily Squall, in that order; Replay the tutorial', async ({
    page,
  }) => {
    await boot(page, DEV_URL);
    await expect(page.getByTestId('title').locator('button.sw-btn')).toHaveText([
      copy('title.start'),
      DAILY,
    ]);
    // A first-timer's Start opens the first battle itself (the region map comes after the
    // tutorial has been played once), and the run is saved.
    await page.getByTestId('start').tap();
    await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
    // calm16 (R-10.1b): the tutorial's first cue (the Drowned's intents) waits for turn 2, so
    // end the calm turn and let it show before leaving.
    await page.waitForFunction(
      () => (window as unknown as { __sw: { battle?: unknown } }).__sw.battle != null,
    );
    await pastCalm(page);
    await expect(page.locator('.sw-read[data-help] .sw-read__body')).toHaveText(
      copyPattern('tutorial.intents', {}, { anchor: true }),
    );
    await page.evaluate(() =>
      (window as unknown as { __sw: { toTitle(): Promise<void> } }).__sw.toTitle(),
    );
    const buttons = page.getByTestId('title').locator('button.sw-btn');
    await expect(buttons).toHaveText([/^Continue · /, copy('title.newRun'), DAILY]); // literal: title.ts's Continue
    for (const b of await buttons.all()) {
      const r = await b.boundingBox();
      expect(r && r.height >= 44 && r.y + r.height <= 390 && r.x + r.width <= 844).toBe(true);
    }
    await shot(page, 'integrate/title-844x390-saved');

    // New run over a saved run asks first, in an in-game panel, and "Keep my run" backs out.
    await page.getByTestId('start').tap();
    await expect(page.getByTestId('new-run-ask')).toContainText(copy('title.ask.line'));
    for (const id of ['new-run-keep', 'new-run-confirm']) {
      const r = await page.getByTestId(id).boundingBox();
      expect(r && r.height >= 44 && r.y + r.height <= 390).toBe(true);
    }
    await page.getByTestId('new-run-keep').tap();
    await expect(page.getByTestId('new-run-ask')).toHaveCount(0);
    await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
    await expect(buttons).toHaveText([/^Continue · /, copy('title.newRun'), DAILY]); // literal: title.ts's Continue

    // Replay the tutorial forgets what was seen (the first cue, the Drowned's intents since
    // onboard13, was seen on the battle above; there is no deploy cue since D-032).
    const seen = () =>
      page.evaluate(() => localStorage.getItem('thunderclap:squallwright:tutorial') ?? '');
    await expect.poll(seen).toContain('intents');
    const replay = page.getByTestId('replay-tutorial');
    const box = await replay.boundingBox();
    expect(box && box.height >= 44).toBe(true);
    await replay.tap();
    await expect(replay).toHaveText(copy('title.replayed'));
    expect(await seen()).not.toContain('intents');
  });
});

test('the title at 1280x720: the ways in are opaque and one line each (launch1)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await boot(page, DEV_URL);
  // A saved run, so New run and the Daily Squall share a row.
  await page.getByTestId('start').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.evaluate(() =>
    (window as unknown as { __sw: { toTitle(): Promise<void> } }).__sw.toTitle(),
  );
  await expect(page.getByTestId('daily')).toBeVisible();
  const looks = await page.evaluate(() =>
    ['start', 'daily'].map((id) => {
      const b = document.querySelector<HTMLElement>(`[data-testid="${id}"]`) as HTMLElement;
      const cs = getComputedStyle(b);
      const lineHeight = Number.parseFloat(cs.fontSize) * 1.3;
      const r = document.createRange();
      r.selectNodeContents(b);
      return {
        id,
        // Storm Carnival (D-032): a gold or navy gradient, else a flat colour.
        bg: cs.backgroundImage.includes('gradient') ? cs.backgroundImage : cs.backgroundColor,
        lines: Math.round(r.getBoundingClientRect().height / lineHeight),
        fits: b.scrollWidth <= b.clientWidth + 1,
      };
    }),
  );
  for (const l of looks) {
    expect(l.bg, l.id).not.toMatch(/rgba\(.*, 0\)|transparent/);
    expect(l.lines, l.id).toBeLessThanOrEqual(1);
    expect(l.fits, l.id).toBe(true);
  }
});
