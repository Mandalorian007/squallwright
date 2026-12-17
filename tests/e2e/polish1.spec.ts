/**
 * polish1 (launch follow-ups): a phone rotated mid-battle, portrait → landscape → portrait, keeps
 * every HUD widget inside its region. The Almanac's flip used to replay whenever the layout moved
 * it to another region, and the layout measured it mid-flip ("hud-almanac overflows its top
 * region (81px in 64px)").
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/polish1/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

type Win = {
  __sw: { battle: { busy(): boolean; state(): { battle: { phase: string } | null } } | null };
  __swOverflows(): unknown[];
};

const overflows = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__swOverflows());

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

/** Past any one-shot animation the layout change could have started (the flip is 0.3 s). */
async function settle(page: Page): Promise<void> {
  await frames(page);
  await page.waitForTimeout(450);
}

test.describe('polish1: rotating mid-battle', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });

  test('portrait → landscape → portrait: nothing overflows, the Almanac does not re-flip', async ({
    page,
  }) => {
    const warned: string[] = [];
    page.on('console', (m) => {
      if (m.text().includes('overflows its')) warned.push(m.text());
    });
    await boot(page, `${DEV_URL}?scene=battle&seed=1`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    // Deploy shows no card ("None yet"); Begin draws turn 1's card, and the Almanac flips to it.
    await page.getByRole('button', { name: /^Begin$/i }).click();
    await page.waitForFunction(
      () => (window as unknown as Win).__sw.battle?.state().battle?.phase === 'player',
    );
    await idle(page);
    await settle(page);
    expect(await overflows(page)).toEqual([]);

    await page.setViewportSize({ width: 844, height: 390 });
    await settle(page);
    expect(await overflows(page)).toEqual([]);
    await shot(page, 'polish1/rotate-landscape');

    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page);
    // Read at once, as the layout's own check does: a replayed flip would be mid-turn now.
    expect(await overflows(page)).toEqual([]);
    await expect(page.locator('.sw-alm[data-flip]')).toHaveCount(0);
    await settle(page);
    expect(await overflows(page)).toEqual([]);
    await shot(page, 'polish1/rotate-portrait');
    expect(warned).toEqual([]);
  });
});
