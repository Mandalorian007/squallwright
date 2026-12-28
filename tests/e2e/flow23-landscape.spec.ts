/**
 * flow23 (panel23 #10), phone landscape polish:
 *  - a bark hangs under the top bar, clear of the help line, so the help line keeps its words
 *    (it went blank: an empty bar); in portrait the pill sits on the line and its words step aside;
 *  - the picked hero's card reads "Aiming Bolt" while an ability is armed, not "Ready";
 *  - the story card shows its whole stage (the scene and the speaker) beside the lines, not a
 *    third-of-the-screen strip with the speaker hidden.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, pastCalm, shot } from './helpers';

type Win = {
  __sw: {
    battle: {
      busy(): boolean;
      legal(): { type: string }[];
      dispatch(a: unknown): void;
      bark(): string | null;
    } | null;
  };
};

async function battle(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&seed=1`);
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await pastCalm(page);
}

/** Play abilities until a hero barks (seed 1's first kill). */
async function untilBark(page: Page): Promise<string | null> {
  const acts = await page.evaluate(() =>
    (window as unknown as Win).__sw.battle!.legal().filter((a) => a.type === 'ability'),
  );
  for (const a of acts) {
    const ok = await page.evaluate((a) => {
      const bt = (window as unknown as Win).__sw.battle!;
      if (!bt.legal().some((l) => JSON.stringify(l) === JSON.stringify(a))) return false;
      bt.dispatch(a);
      return true;
    }, a);
    if (!ok) continue;
    await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
    const said = await page.evaluate(() => (window as unknown as Win).__sw.battle!.bark());
    if (said) return said;
  }
  return null;
}

const helpBlank = (page: Page) =>
  page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('.sw-read .sw-read__body');
    return !body || getComputedStyle(body).visibility === 'hidden' || !body.textContent?.trim();
  });

test.describe('flow23 landscape @ 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('a bark leaves the help line its words', async ({ page }) => {
    test.setTimeout(120_000);
    await battle(page);
    expect(await untilBark(page), 'a hero speaks on the first kill of seed 1').toBeTruthy();
    await expect(page.getByTestId('bark')).toBeVisible();
    expect(await helpBlank(page)).toBe(false);
    await shot(page, 'flow23/landscape-bark');
  });

  test('the aiming hero card names the ability, not Ready', async ({ page }) => {
    await battle(page);
    await page.locator('.sw-wcard[data-wright="wren"]').click();
    const ab = page.locator('.sw-abtn:visible:not([disabled])').first();
    await ab.click();
    const name = (await ab.locator('.sw-abtn__name').textContent())?.trim() ?? '';
    const state = page.locator('.sw-wcard[data-wright="wren"] .sw-wcard__state');
    await expect(state).not.toHaveText(copy('hud.dock.ready'));
    await expect(state).toHaveText(new RegExp(name, 'i'));
    await shot(page, 'flow23/landscape-aiming');
  });

  test.describe('a fresh profile', () => {
    test.use({ storySeen: false });

    test('the story card shows the whole stage and the speaker', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=fake&seed=3`);
      await page.getByTestId('start').click();
      await expect(page.getByTestId('story')).toBeVisible();
      await page.waitForTimeout(600); // sleep-ok: the bust's rise
      const stage = (await page.getByTestId('story-stage').boundingBox())!;
      expect(stage.height).toBeGreaterThan(390 * 0.8);
      await expect(page.getByTestId('story-bust')).toBeVisible();
      await shot(page, 'flow23/landscape-story');
    });
  });
});

test.describe('flow23 portrait @ 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a bark on the help line still steps its words aside', async ({ page }) => {
    test.setTimeout(120_000);
    await battle(page);
    expect(await untilBark(page)).toBeTruthy();
    expect(await helpBlank(page)).toBe(true);
  });
});
