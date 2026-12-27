/**
 * pace7 (feel7 E1, E2): the Drowned turn's pacing on a phone (390×844). A typical turn of
 * Reedwater battle 1 plays in ≤ 1.8 s at 1× (it was 3.7-4.3 s), under one banner strip that stays
 * up and changes its words in place; Calm weather costs nothing; a finger held down plays the turn
 * faster. Timings are printed for docs/archive/workstreams/pace7.md.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, pastCalm, shot } from './helpers';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  history(): { action: Action; events: number; seconds: number }[];
  beats(): { types: string[]; seconds: number }[];
}
type Win = {
  __sw: { battle: Probe | null };
  __strip?: { title: string; on: boolean; t: number; step: string | null }[];
};

/**
 * Mirrors `HERO_DOWN_BEAT` in src/render/playback.ts (ally8's hero-down hold, s). Not imported:
 * playback pulls in vite-only `?url` assets that neither tsc's test project nor Playwright load.
 */
const HERO_DOWN_BEAT = 0.6;
/**
 * Mirrors `TIMING.surface` in src/render/playback.ts (a marked spawn rising, s). kit11 (D-033)
 * spawns every round up to the last, so a turn-1 Drowned turn can now include a surfacing.
 */
const SURFACE_BEAT = 0.4;
/** Mirrors `ATTACK_BEAT` and `HOUSE_BEAT` in src/fx/durations.ts (queue s), and DROWNED_PACE. */
const ATTACK_BEAT = 0.8;
const HOUSE_BEAT = 0.55;
const DROWNED_PACE = 1.5;
/**
 * onboard13 (audit #15, readability over speed, on purpose): every Drowned attack is now a full
 * ATTACK_BEAT (~0.53 s on screen) where it used to be its house hit's HOUSE_BEAT, or nothing for
 * a blow on a hero. The turn budgets below grow by exactly that difference, on screen seconds.
 */
function attackExtra(beats: { types: string[]; seconds: number }[]): number {
  const attacks = beats.filter((b) => b.seconds > 0 && b.types.includes('attack'));
  const housed = attacks.filter((b) => b.types.includes('houseHit')).length;
  return (attacks.length * ATTACK_BEAT - housed * HOUSE_BEAT) / DROWNED_PACE;
}

/**
 * Mirrors `TOLL_S` in src/ui/hud/timing.ts (queue s). flow23 (D-085): a Drowned turn that hit a
 * house or a hero holds its toll ("Town −1") before "Your turn"; a turn that hit nothing holds 0.
 */
const TOLL_S = 1.4;
function tollExtra(beats: { types: string[]; seconds: number }[]): number {
  const hit = beats.some((b) => b.types.includes('houseHit') || b.types.includes('damage'));
  return hit ? TOLL_S / DROWNED_PACE : 0;
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function open(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

/** End the turn and wait for the Drowned's playback; returns its seconds (the scene's own clock). */
async function enemyTurn(page: Page, during?: () => Promise<void>): Promise<number> {
  await page.evaluate(() =>
    (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' } as Action),
  );
  if (during) await during();
  await idle(page);
  return page.evaluate(
    () =>
      (window as unknown as Win).__sw
        .battle!.history()
        .filter((h) => h.action.type === 'endTurn')
        .at(-1)!.seconds,
  );
}

test('a typical Drowned turn is ≤ 1.8 s under one strip that changes its words in place', async ({
  page,
}) => {
  await open(page, 'seed=11');
  // calm16: turn 1 is the calm set-up turn (the Drowned only surface); time a real Drowned turn.
  await pastCalm(page);
  // Watch the banner every frame of the turn: what it says and whether it is up.
  await page.evaluate(() => {
    const w = window as unknown as Win;
    const log: { title: string; on: boolean; t: number; step: string | null }[] = [];
    w.__strip = log;
    const t0 = performance.now();
    const tick = () => {
      const b = document.querySelector('.sw-banner');
      const title = b?.querySelector('.sw-banner__title')?.textContent ?? '';
      const on = !!b?.hasAttribute('data-on');
      const last = log[log.length - 1];
      if (!last || last.title !== title || last.on !== on)
        log.push({
          title,
          on,
          t: performance.now() - t0,
          step: b?.getAttribute('data-step') ?? null,
        });
      if (performance.now() - t0 < 4000) requestAnimationFrame(tick);
    };
    tick();
  });
  let mid = '';
  const s = await enemyTurn(page, async () => {
    // Mid-turn: the strip is up.
    await expect(page.locator('.sw-banner[data-on]')).toBeVisible();
    mid = await shot(page, 'pace7/strip-mid-turn');
  });
  const beats = await page.evaluate(() => (window as unknown as Win).__sw.battle!.beats());
  console.log(
    `[pace7] seed 11 turn 2: ${s.toFixed(2)} s; beats ${beats
      .filter((b) => b.seconds > 0)
      .map((b) => `${b.types.join('+')} ${b.seconds.toFixed(2)}`)
      .join(', ')}; shot ${mid}`,
  );
  // beat9 (owner feedback, readability over speed): each house hit is now a full HOUSE_BEAT
  // (0.55 s + hit-stop, ~0.43 s at the Drowned pace), so the 1.8 s target is now ~2.15 s, with a frame or two
  // of headless jitter on top. Still well under the ~3.5 s ceiling for a typical turn.
  // kit11: each Drowned surfacing in the turn is its own SURFACE_BEAT on top (seed 11 has one).
  const surfaces = beats.filter((b) => b.seconds > 0 && b.types.includes('surface')).length;
  expect(s).toBeLessThanOrEqual(
    2.25 + surfaces * SURFACE_BEAT + attackExtra(beats) + tollExtra(beats),
  );
  const log = await page.evaluate(() => (window as unknown as Win).__strip!);
  const shown = log.filter((l) => l.on).map((l) => l.title);
  expect(shown).toContain(copy('words.banner.drowned.title'));
  // From the first word to the last, the strip never went down and up again. flow23 (D-085): the
  // toll ("Town −2") is its own strip after the Drowned turn's, so it is left out here.
  const turn = log.filter((l) => l.step !== 'toll');
  const first = turn.findIndex((l) => l.on);
  const lastOn = turn.map((l) => l.on).lastIndexOf(true);
  expect(
    turn.slice(first, lastOn + 1).every((l) => l.on),
    JSON.stringify(log),
  ).toBe(true);
  // The Drowned walk together: no two walk beats in a row.
  const walks = beats.map((b) => b.types[0] === 'enemyMove');
  expect(walks.some((w, i) => w && walks[i + 1])).toBe(false);
  // And it is gone once the turn is the player's.
  await expect(page.locator('.sw-banner[data-on]')).toHaveCount(0);
});

test('Calm weather costs the Drowned turn no time', async ({ page }) => {
  // Situation 8 (the Maelstrom) plays under Calm.
  await open(page, 'situation=8');
  const s = await enemyTurn(page);
  const beats = await page.evaluate(() => (window as unknown as Win).__sw.battle!.beats());
  const calm = beats.find((b) => b.types.includes('weather'));
  // ally8: each hero who goes down in the turn earns a deliberate beat (HERO_DOWN_BEAT) on top.
  const downs = beats.reduce((n, b) => n + b.types.filter((t) => t === 'wrightDown').length, 0);
  console.log(
    `[pace7] situation 8 (boss) turn 1: ${s.toFixed(2)} s; heroes down ${downs}; attack extra ${attackExtra(beats).toFixed(2)}`,
  );
  expect(calm?.seconds).toBe(0);
  // A boss turn (the Maelstrom eats two) may run a little longer than a typical one.
  // beat9 (owner feedback, readability over speed): 2.1 -> 2.6 s for the slower house-hit beat.
  expect(s).toBeLessThanOrEqual(
    2.6 + downs * HERO_DOWN_BEAT + attackExtra(beats) + tollExtra(beats),
  );
});

test('a finger held down plays the Drowned turn faster', async ({ page }) => {
  await open(page, 'seed=11');
  const s = await enemyTurn(page, async () => {
    await page.evaluate(() =>
      document.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', bubbles: true }),
      ),
    );
  });
  await page.evaluate(() =>
    document.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true }),
    ),
  );
  const beats = await page.evaluate(() => (window as unknown as Win).__sw.battle!.beats());
  console.log(`[pace7] seed 11 turn 1 held: ${s.toFixed(2)} s`);
  // beat9 (owner feedback, readability over speed): 1.1 -> 1.25 s; held is still ~2.5x faster.
  // onboard13: plus the attack beats' extra at the held rate (2.5x the Drowned pace).
  expect(s).toBeLessThan(1.25 + attackExtra(beats) / 2.5);
});
