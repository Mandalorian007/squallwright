/**
 * story13: the story is told between battles, once per save, and never blocks play.
 *   - A fresh save: Start opens the prologue (Skip on show, lines arrive per tap); the last tap
 *     opens the board. The prologue does not show again on the next run.
 *   - In battle a bark is one slim line under the top bar that takes no taps and fades.
 * The fixture marks every scene seen; this spec turns that off (`storySeen: false`).
 */

import { loadStory } from '../../src/content/story';
import { expect, test } from './fixtures';
import { boot, DEV_URL, pastCalm, shot } from './helpers';
import { storyNext } from './keys-b';

type Win = {
  __sw: {
    battle?: {
      busy(): boolean;
      bark(): string | null;
      legal(): { type: string }[];
      dispatch(a: unknown): unknown;
    };
  };
};

const W = 390;
const H = 844;

test.use({ storySeen: false });

test('the prologue plays once before the first battle, and Skip is always there', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: W, height: H });
  await boot(page, `${DEV_URL}?sw=fake&seed=3`);
  await page.getByTestId('start').click();

  const story = page.getByTestId('story');
  await expect(story).toBeVisible();
  await expect(page.locator('#app[data-scene="story"]')).toBeAttached();
  await expect(page.getByTestId('story-skip')).toBeVisible();
  await expect(story).toContainText(loadStory().scenes.prologue!.kicker);
  await expect(story.locator('.sw-story__line')).toHaveCount(1);
  await shot(page, 'story13/prologue-390');
  // integrate15: flow15 made the card ignore taps for its first 350 ms (OPEN_GUARD_MS in
  // src/ui/story-card.ts, so a battle's last tap cannot skip line one): storyNext taps until
  // the card answers.
  await storyNext(page);
  await expect(story.locator('.sw-story__line')).toHaveCount(2);

  await page.getByTestId('story-skip').click();
  await expect(story).toHaveCount(0);
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  const seen = await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:story'));
  expect(seen).toContain('prologue');
  // roster16: let the battle's top bar settle before the layout guard reads it (Wren's Millrace
  // has no waves, so its goal line, "Clear the shore", is a little wider than "Hold the shore").
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    return !!b && !b.busy();
  });
  // fix25a: in portrait the battle-1 bonus pill takes the aim line's place.
  await expect(page.locator('.sw-turn__bonus')).toBeVisible();
  await expect(page.locator('.sw-turn__aim')).toBeHidden();
});

test('a bark is a slim line under the top bar that ignores taps and fades', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: W, height: H });
  await boot(page, `${DEV_URL}?scene=battle&seed=1`);
  await page.waitForFunction(() => !!(window as unknown as Win).__sw.battle);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  // calm16 (R-10.1b): nothing to kill on the calm turn; the first kill comes on turn 2.
  await pastCalm(page);

  let said: string | null = null;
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
    said = await page.evaluate(() => (window as unknown as Win).__sw.battle!.bark());
    if (said) break;
  }
  expect(said, 'a hero speaks on the first kill of seed 1').toBeTruthy();
  const bark = page.getByTestId('bark');
  await expect(bark).toBeVisible();
  expect(await bark.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  const box = (await bark.boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(48);
  expect(box.y + box.height).toBeLessThan(H * 0.2);
  await shot(page, 'story13/bark-390');
  await expect(bark).toBeHidden({ timeout: 4000 });
});
