/**
 * unlocks21: star unlocks. Seeded 5 stars short of nothing, a won run battle crosses the first
 * threshold (6 ★) and its result shows "New: Hoarfrost…"; the Records page lists the unlocks with
 * progress; with 15+ stars the hero colours row picks Dusk, and the board's heroes draw with it.
 * The win uses the dev probe as records21.spec.ts does. 390x844; the hub is the fixtures' stub.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/unlocks21/.
 */
import type { Page } from '@playwright/test';
import UNLOCKS from '../../src/content/data/unlocks.json' with { type: 'json' };
import { loadContent } from '../../src/content/index';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  copy,
  copyPattern,
  DEV_URL,
  pastCalm,
  screen,
  shot,
} from './helpers';
import { anyOf } from './keys-b';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
    run: { state(): GameState } | null;
    keep(state: GameState): void;
    toTitle(): Promise<void>;
    heroTint(): { tint: readonly number[] | null; drawn: number };
  };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tid = (page: Page, id: string) => page.getByTestId(id);
const HOARFROST = loadContent().upgrades.hoarfrost.name;
const GO = anyOf(
  copyPattern('words.go.continue', {}, { anchor: true }),
  copyPattern('words.go.seeRun', {}, { anchor: true }),
);
const startButton = (page: Page) => page.getByRole('button', { name: copy('title.start') });
/** "New: Hoarfrost and N more. See Records". */
const newMany = (more: number) => copy('unlocks.newMany', { name: HOARFROST, more });
/** The stars each unlock needs, low first (unlocks.json). */
const AT = UNLOCKS.unlocks.map((u) => u.stars);
const SEEDED = 5; // 'mill-dam': 3, blowhole: 2
const AFTER_WIN = SEEDED + 2;

// change27: the seeds below are counted against unlocks.json. A threshold change that moves them
// out of step fails here, by name, not as a toast that never shows up: re-count the seeds.
/** fix29b: the toast never covers the reward card's heading or its buttons. */
async function clearOfHeading(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
): Promise<void> {
  for (const sel of ['.sw-run__h', '.sw-run__foot button']) {
    for (const r of await page.locator(sel).all()) {
      const b = await r.boundingBox();
      if (!b) continue;
      const apart =
        b.y >= box.y + box.height ||
        box.y >= b.y + b.height ||
        b.x >= box.x + box.width ||
        box.x >= b.x + b.width;
      expect(apart, `toast clear of ${sel}`).toBe(true);
    }
  }
}

test('the seeds fit the thresholds in unlocks.json', () => {
  expect(UNLOCKS.unlocks[0]?.id, 'the first unlock is Hoarfrost').toBe('hoarfrost');
  expect(SEEDED, 'the seed is short of the first unlock').toBeLessThan(AT[0]!);
  expect(AFTER_WIN, 'a 2-star win crosses the first unlock').toBeGreaterThanOrEqual(AT[0]!);
  expect(AFTER_WIN, 'and not the second').toBeLessThan(AT[1]!);
  expect(15, 'the 15-star seed crosses the first two only').toBeGreaterThanOrEqual(AT[1]!);
  expect(15).toBeLessThan(AT[2]!);
  expect(48, 'the 48-star seed crosses all of them').toBeGreaterThanOrEqual(AT.at(-1)!);
});

/** Deploy (if the battle opens on it) until the board is in play. */
async function toPlay(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  // Deploy (if the battle opens on it): any legal placement, until the board is in play.
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (!b) return false;
      if (b.busy()) {
        b.skip();
        return false;
      }
      const s = b.state().battle;
      if (s?.phase === 'player' && b.legal().some((a) => a.type === 'move')) return true;
      if (s?.phase === 'deploy') {
        const a = b.legal()[0];
        if (a) b.dispatch(a);
      }
      return false;
    },
    undefined,
    { timeout: 60_000, polling: 100 },
  );
}

/** Play the battle on screen to a win: deploy, clear the shore, one move. */
async function winBattle(page: Page, housesHit: number): Promise<string> {
  await toPlay(page);
  await pastCalm(page);
  const mapId = await page.evaluate((hits) => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    s.stats.housesHit = hits;
    // depth24 (D-087): the bonus goal (the third star) counts as met, so the stars stay
    // win + no house hit + bonus whatever map the run drew: 1 hit is 2 stars, a clean win 3.
    if (s.bonus) {
      const { failed: _failed, ...bonus } = s.bonus;
      s.bonus = { ...bonus, done: true };
    }
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
    return s.mapId;
  }, housesHit);
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      return b?.state().battle?.phase === 'won';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
  return mapId;
}

/** Fresh storage: tutorial done, the given best stars per map. */
async function seed(page: Page, best: Record<string, number>) {
  await boot(page, DEV_URL);
  await page.evaluate((b) => {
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
    localStorage.setItem('thunderclap:squallwright:battles', env({ version: 1, best: b }));
  }, best);
  await boot(page, DEV_URL);
}

test('crossing a threshold reveals the unlock; Records lists it with progress', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // 5 stars on boss maps a first run battle can't be.
  await seed(page, { 'mill-dam': 3, blowhole: 2 });
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'unlock-toast')).toHaveCount(0);
  await startButton(page).click();
  await expect(screen(page, 'run')).toBeAttached();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await winBattle(page, 1); // 2 stars: 7 in all
  // Not over the board: said once the run screen is up.
  await expect(tid(page, 'unlock-toast')).toHaveCount(0);
  const go = page.locator('.sw-panel').getByRole('button', { name: GO });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
  const toast = tid(page, 'unlock-toast');
  await expect(toast).toBeVisible({ timeout: 10_000 });
  await expect(toast).toHaveText(
    copyPattern('unlocks.newUpgrade', { name: HOARFROST }, { anchor: true }),
  );
  await expect(toast).toHaveCount(1);
  // Under the run strip, never over "The Reedwater / Town".
  await animationsDone(page);
  const strip = await tid(page, 'run-strip').boundingBox();
  const box = await toast.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
  await clearOfHeading(page, box!);
  await shot(page, 'unlocks21/reveal-run-390x844');
  // Revealed once: back at the title it doesn't say it again.
  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  await expect(screen(page, 'title')).toBeAttached();
  // Marked seen when it was said, so no later screen says it again.
  expect(
    await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:unlocks')),
  ).toContain('"hoarfrost"');
  await expect(tid(page, 'unlock-toast')).toHaveCount(0);
  await tid(page, 'title-records').click();
  await expect(tid(page, 'records')).toBeVisible();
  await expect(tid(page, 'unlock-hoarfrost')).toHaveAttribute('data-earned', '');
  await expect(tid(page, 'unlock-dusk')).not.toHaveAttribute('data-earned', '');
  // polish31: the stars still to earn, as on the cards.
  await expect(tid(page, 'unlock-dusk')).toContainText(
    copy('unlocks.progress', { n: AT[1]! - AFTER_WIN }),
  );
  const duskName = (await tid(page, 'unlock-dusk').locator('.sw-records__name').textContent())!;
  await expect(tid(page, 'records-unlocks-progress')).toContainText(
    copy('flow.reward.unlockNext', { n: AT[1]! - AFTER_WIN, name: duskName }),
  );
  // No scheme earned yet: no colour row.
  await expect(tid(page, 'scheme-usual')).toHaveCount(0);
  await tid(page, 'unlock-dusk').scrollIntoViewIfNeeded();
  await shot(page, 'unlocks21/records-390x844');
});

test('with Dusk earned the colour row picks it, and the heroes wear it', async ({ page }) => {
  test.setTimeout(180_000);
  await seed(page, { 'mill-dam': 3, blowhole: 3, 'still-pool': 3, 'the-eye': 3, weir: 3 });
  await expect(screen(page, 'title')).toBeAttached();
  // Both unlocks this total crosses, said at the title as one line (stars from before).
  await expect(tid(page, 'unlock-toast')).toHaveText(newMany(1), {
    timeout: 10_000,
  });
  await animationsDone(page);
  await expect(tid(page, 'unlock-toast')).toHaveCount(1);
  await shot(page, 'unlocks21/reveal-title-390x844');
  await tid(page, 'title-records').click();
  await expect(tid(page, 'unlock-dusk')).toHaveAttribute('data-earned', '');
  await expect(tid(page, 'scheme-usual')).toHaveAttribute('aria-pressed', 'true');
  await tid(page, 'scheme-dusk').scrollIntoViewIfNeeded();
  await tid(page, 'scheme-dusk').click();
  await expect(tid(page, 'scheme-dusk')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'unlocks21/colours-390x844');
  const kept = await page.evaluate(() => localStorage.getItem('thunderclap:squallwright:unlocks'));
  expect(kept).toContain('"scheme":"dusk"');
  await tid(page, 'records-done').click();
  expect((await page.evaluate(() => (window as unknown as Win).__sw.heroTint())).tint).toEqual([
    0.74, 0.87, 1.18,
  ]);
  // On the board: hero instances draw with the scheme.
  await startButton(page).click();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await toPlay(page);
  await pastCalm(page);
  const before = (await page.evaluate(() => (window as unknown as Win).__sw.heroTint())).drawn;
  await expect
    .poll(async () => (await page.evaluate(() => (window as unknown as Win).__sw.heroTint())).drawn)
    .toBeGreaterThan(before);
  await shot(page, 'unlocks21/board-dusk-390x844');
  // The usual colours again: nothing more drawn tinted.
  await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
  await tid(page, 'title-records').click();
  await tid(page, 'scheme-usual').click();
  expect((await page.evaluate(() => (window as unknown as Win).__sw.heroTint())).tint).toBeNull();
});

test('an old save with every unlock gets one toast; Gilded on the board', async ({ page }) => {
  test.setTimeout(180_000);
  const best: Record<string, number> = {};
  for (const m of [
    'mill-dam',
    'blowhole',
    'still-pool',
    'the-eye',
    'weir',
    'the-cut',
    'sluice',
    'reedbeds',
    'millrace',
    'needles',
    'sea-wall',
    'the-light',
    'the-stair',
    'windbreak',
    'black-ice',
    'floodmeadow',
  ])
    best[m] = 3; // 48 stars
  await seed(page, best);
  await expect(screen(page, 'title')).toBeAttached();
  await expect(tid(page, 'unlock-toast')).toHaveText(newMany(AT.length - 1), {
    timeout: 10_000,
  });
  await animationsDone(page);
  await expect(tid(page, 'unlock-toast')).toHaveCount(1);
  await tid(page, 'title-records').click();
  await tid(page, 'scheme-gilded').scrollIntoViewIfNeeded();
  await tid(page, 'scheme-gilded').click();
  await tid(page, 'records-done').click();
  await startButton(page).click();
  await tid(page, 'run-region-reedwater').click();
  await tid(page, 'run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await toPlay(page);
  await pastCalm(page);
  await animationsDone(page);
  await shot(page, 'unlocks21/board-gilded-390x844');
});

test.describe('landscape', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test('the run-screen reveal sits under the strip', async ({ page }) => {
    test.setTimeout(180_000);
    await seed(page, { 'mill-dam': 3, blowhole: 2 });
    await startButton(page).click();
    await tid(page, 'run-region-reedwater').click();
    await tid(page, 'run-set-out').click();
    await winBattle(page, 1);
    const go = page.locator('.sw-panel').getByRole('button', { name: GO });
    await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
    if (await go.isVisible()) await go.click();
    await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
    const toast = tid(page, 'unlock-toast');
    await expect(toast).toBeVisible({ timeout: 10_000 });
    await animationsDone(page);
    const strip = await tid(page, 'run-strip').boundingBox();
    const box = (await toast.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
    await clearOfHeading(page, box);
    expect(box.y + box.height).toBeLessThanOrEqual(390);
    await shot(page, 'unlocks21/reveal-run-844x390');
  });
});
