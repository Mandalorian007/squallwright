/**
 * story21: a run lost in a region plays that region's loss beat before the run's end screen, and
 * a won run plays the ending, then "Same time next storm?", and the title nudges a new run
 * (Tempest, after a Squall win). The fixture marks every scene seen; this spec turns that off.
 * Levers: the run gallery (`?scene=run`, `__swRun.jump`) stages the state, and `__sw.afterBattle`
 * opens the run screens as a battle ending there does (main.ts withStory).
 */

import { loadStory } from '../../src/content/story';
import type { GameState } from '../../src/rules/types';
import { expect, type Page, test } from './fixtures';
import { animationsDone, boot, copy, DEV_URL, shot } from './helpers';
import { storyNext } from './keys-b';

const STORY = loadStory();

type Win = {
  __sw: { afterBattle(s: GameState): Promise<void>; toTitle(): Promise<void> };
  __swRun: { jump(j: string): void; state(): GameState };
};

const W = 390;
const H = 844;

test.use({ storySeen: false, viewport: { width: W, height: H } });

/** A run from the gallery, jumped to `jump`, set in `region`. */
async function staged(page: Page, jump: string, region: string): Promise<GameState> {
  await boot(page, `${DEV_URL}?scene=run&seed=1`);
  return page.evaluate(
    ([j, r]) => {
      const w = window as unknown as Win;
      w.__swRun.jump(j!);
      const s = structuredClone(w.__swRun.state());
      s.run!.region = r!;
      return s;
    },
    [jump, region],
  );
}

/** Tap the card to its last line (`lines` in all; the next tap would end it). */
const tapTo = async (page: Page, lines: number) => {
  const story = page.getByTestId('story');
  // The card ignores taps for its first 350 ms (OPEN_GUARD_MS) and taps closer than TAP_GAP_MS:
  // storyNext taps until it answers.
  for (let n = 2; n <= lines; n++) {
    await storyNext(page);
    await expect(story.locator('.sw-story__line')).toHaveCount(n);
  }
};

test('a run lost on the Gale Cliffs plays its own loss beat, then the end screen', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const lost = await staged(page, 'lost', 'gale-cliffs');
  expect(lost.run?.stage).toBe('lost');
  void page.evaluate((s) => (window as unknown as Win).__sw.afterBattle(s), lost);
  const story = page.getByTestId('story');
  await expect(story).toBeVisible();
  await expect(story).toContainText(STORY.scenes['lost:gale-cliffs']!.title);
  await expect(page.getByTestId('story-skip')).toBeVisible();
  await tapTo(page, 3);
  await shot(page, 'story21/lost-gale-cliffs-390');
  await page.getByTestId('story-skip').click();
  await expect(story).toHaveCount(0);
  await expect(page.getByTestId('run-lost')).toBeVisible();
  const seen = await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:story'));
  expect(seen).toContain('lost:gale-cliffs');
});

test('a won run: the ending, then "Same time next storm?", then a title that nudges Tempest', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const won = await staged(page, 'won', 'drowned-bay');
  expect(won.run?.stage).toBe('won');
  void page.evaluate((s) => (window as unknown as Win).__sw.afterBattle(s), won);
  const story = page.getByTestId('story');
  await expect(story).toContainText(STORY.scenes.ending!.title);
  await animationsDone(page);
  await page.getByTestId('story-skip').click();
  // The closing beat follows on its own.
  await expect(story).toContainText(STORY.scenes['next-storm']!.kicker);
  await tapTo(page, 3);
  await expect(story).toContainText(STORY.scenes['next-storm']!.title);
  await shot(page, 'story21/next-storm-390');
  await page.getByTestId('story-skip').click();
  await expect(page.getByTestId('run-won')).toBeVisible();

  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  const nudge = page.getByTestId('next-storm');
  await expect(nudge).toHaveText(
    copy('title.nextStorm.tempest', { level: copy('difficulty.levels.tempest.name') }),
  );
  await expect(page.getByTestId('start')).toBeVisible();
  await shot(page, 'story21/title-nudge-390');
  // It survives a reload (remembered with the story).
  await boot(page, DEV_URL);
  await expect(page.getByTestId('next-storm')).toBeVisible();
});
