/**
 * testkeys (wave 19) helpers for the specs on the second half of the sweep. Kept apart from
 * helpers.ts so two lanes could add to them at once; fold in when convenient.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { WRIGHT_IDS } from '../../src/rules/types';
import { copyPattern, tapCentre, tapTile } from './helpers';

/** One RegExp that matches any of `res` (their sources joined with `|`, flags of the first). */
export const anyOf = (...res: RegExp[]): RegExp =>
  new RegExp(res.map((r) => `(?:${r.source})`).join('|'), res[0]?.flags);

/**
 * The board tile of the first hero standing on it (dev server's `__sw.battle`), or null when
 * none is placed yet (deploy). For "a tap on a hero under the card never picks them".
 */
export function heroTile(page: Page): Promise<[number, number] | null> {
  return page.evaluate((ids: readonly string[]) => {
    type U = { id: string; x: number; y: number; hp: number };
    const w = window as unknown as {
      __sw: { battle: { state(): { battle: { units: U[] } | null } } | null };
    };
    const units = w.__sw.battle?.state().battle?.units ?? [];
    const hero = units.find((u) => ids.includes(u.id) && u.hp > 0);
    return hero ? ([hero.x, hero.y] as [number, number]) : null;
  }, WRIGHT_IDS);
}

/**
 * Tap a hero's tile while an overlay (an intro card) covers the board; with no hero placed,
 * tap the overlay's centre. Either way the tap lands on the overlay, where a player would.
 */
export async function tapHeroUnder(page: Page, overlay: Locator): Promise<void> {
  const at = await heroTile(page);
  if (at) await tapTile(page, at);
  else await tapCentre(page, overlay);
}

/** A loss panel's cause line (`lossCause`: words.loss.*), whatever the turn and house hits. */
export const LOSS_CAUSE: RegExp = anyOf(
  copyPattern('words.loss.wrightsDown'),
  copyPattern('words.loss.noHits'),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => copyPattern('words.loss.hits', { n })),
);

/** How far the open story card has got: its lines, plus 1000 once the end card is up. */
const storyProgress = (page: Page): Promise<number> =>
  page
    .getByTestId('story')
    .evaluate(
      (el) =>
        el.querySelectorAll('.sw-story__line').length +
        (el.querySelector('[data-testid="story-end"]') ? 1000 : 0),
      undefined,
      { timeout: 1_000 },
    )
    .catch(() => -1);

/**
 * Tap the open story card once and see it move on (a line, or the end card). The card ignores
 * taps for its first moments (OPEN_GUARD_MS) and taps too close together (TAP_GAP_MS); neither
 * shows in the DOM, so this taps the card's stage until the card answers, never twice for one
 * step: a tap either moves it on at once or is ignored.
 */
export async function storyNext(page: Page): Promise<void> {
  const before = await storyProgress(page);
  const stage = page.getByTestId('story-stage');
  await expect(async () => {
    if ((await storyProgress(page)) === before) {
      // A click works with or without touch (the specs here run both).
      const box = await stage.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    expect(await storyProgress(page)).not.toBe(before);
  }).toPass({ intervals: [100, 150, 200], timeout: 10_000 });
}
