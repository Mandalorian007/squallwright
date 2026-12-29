/**
 * ipad37 (owner playtest, iPad landscape in Safari, about 1180x700 with the toolbars): the reward
 * card stood taller than the screen and cut "Continue: Battle 2" off at the bottom.
 *
 * At four tablet sizes (iPad landscape with Safari's bars, a 10" iPad, an iPad Pro, an iPad
 * upright), every main screen's primary button is whole on screen with nothing to scroll for, and
 * the page's own layout report (`__swOverflows`) is empty:
 *   - the title, How to play, Settings, Battles and Records, a returning player's daily and its
 *     result card;
 *   - a first battle's HUD and the reward card after a 2★ win (the tallest common card: its
 *     "Next time" line, the replay line, the unlock line and pips, the counts and the road), at
 *     Normal text in English and at Larger text in Spanish;
 *   - the story card and a Drowned intro card;
 *   - the run's other screens from the gallery: the region map, a boss's reward, the upgrade
 *     pick, the guild page, the run won and the run lost.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to IPAD37_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, pastCalm } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
  __swRun: { jump(name: string): void };
}
type Rect = [left: number, top: number, right: number, bottom: number];

const SHOTS = process.env.IPAD37_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Fonts in, every finite animation over (the card's rise, the stars' pop), two frames drawn. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
  await frames(page);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Win).__swOverflows().map(String));

/** The box of the first shown element that matches, in CSS px. */
function rect(page: Page, sel: string): Promise<Rect | null> {
  return page.evaluate((s) => {
    const e = [...document.querySelectorAll<HTMLElement>(s)].find(
      (x) => x.getClientRects().length > 0,
    );
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom] as [number, number, number, number];
  }, sel);
}

/** `sel` is shown, whole inside the viewport, and a full 44 px tall. */
async function whole(page: Page, sel: string, width: number, height: number, what: string) {
  const r = await rect(page, sel);
  expect(r, `${what}: ${sel} is shown`).not.toBeNull();
  const [l, t, rt, b] = r!;
  const at = `${what}: ${sel} at ${[l, t, rt, b].map(Math.round)} in ${width}x${height}`;
  expect(l, at).toBeGreaterThanOrEqual(-0.5);
  expect(t, at).toBeGreaterThanOrEqual(-0.5);
  expect(rt, at).toBeLessThanOrEqual(width + 0.5);
  expect(b, at).toBeLessThanOrEqual(height + 0.5);
  expect(b - t, `${at}: height`).toBeGreaterThanOrEqual(43.5);
}

/** The page itself never scrolls, and neither does `sel` (if given): it all fits. */
async function noScroll(page: Page, what: string, sel?: string) {
  const over = await page.evaluate((s) => {
    const out: Record<string, number> = {};
    const se = document.scrollingElement!;
    out.page = se.scrollHeight - se.clientHeight;
    for (const e of document.querySelectorAll<HTMLElement>('.sw-run')) {
      if (e.getClientRects().length) out.screen = e.scrollHeight - e.clientHeight;
    }
    if (s) {
      const e = document.querySelector<HTMLElement>(s);
      if (e) out[s] = e.scrollHeight - e.clientHeight;
    }
    return out;
  }, sel ?? null);
  for (const [k, v] of Object.entries(over))
    expect(v, `${what}: ${k} overflows by`).toBeLessThanOrEqual(1);
}

/** Past the tutorial, two battles won and a 3-day daily streak through today (title36). */
async function returning(page: Page, url: string): Promise<void> {
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
  await boot(page, url);
  const dates = ['2026-12-25', '2026-12-26', '2026-12-27'];
  await page.evaluate((dates) => {
    localStorage.clear();
    sessionStorage.clear();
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
    // Yesterday and the day before: today's daily is still to play.
    const day = (date: string) => ({
      attempts: 1,
      firstWon: true,
      best: {
        date,
        mapId: 'the-spit',
        won: true,
        reason: 'survived',
        turns: 5,
        turnLimit: 5,
        glass: 6,
        glassMax: 7,
        houses: 8,
        housesSaved: 8,
        kills: 5,
        wrightsDown: 0,
        turnLoss: [0, 0, 0, 0, 0],
      },
    });
    localStorage.setItem(
      'thunderclap:squallwright:daily',
      env({ version: 1, days: Object.fromEntries(dates.slice(0, 2).map((d) => [d, day(d)])) }),
    );
  }, dates);
  await boot(page, url);
  await expect(page.getByTestId('title')).toBeVisible();
  await settled(page);
}

/** Through the set-out screens and any story or intro card, to a turn to play (fit34). */
async function intoBattle(page: Page): Promise<void> {
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip', 'intro-go']) {
      const x = page.getByTestId(id);
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw?.battle;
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
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
}

/** The shore is cleared with the bonus missed (a 2★ win), then a move ends it (fit34). */
async function winTwoStars(page: Page): Promise<void> {
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    if (s.bonus) {
      (s.bonus as { failed?: boolean }).failed = true;
      if (s.bonus.kind === 'quick') s.turn = Math.max(s.turn, (s.bonus.turn ?? 0) + 1);
    }
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
}

/** The battle's controls are on screen and nothing spills; then a 2★ win to the reward card. */
async function battleThenReward(page: Page, w: number, h: number, tag: string): Promise<void> {
  await intoBattle(page);
  await page.waitForTimeout(800);
  await settled(page);
  const ctl = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-ctl button, .sw-end button')]
      .filter((e) => e.getClientRects().length > 0)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return [e.dataset.testid ?? e.className, r.left, r.top, r.right, r.bottom] as const;
      }),
  );
  expect(ctl.length, `${tag}: battle controls`).toBeGreaterThan(0);
  for (const [id, l, t, r, b] of ctl) {
    const at = `${tag}: battle control ${id} at ${[l, t, r, b].map(Math.round)}`;
    expect(l, at).toBeGreaterThanOrEqual(-0.5);
    expect(t, at).toBeGreaterThanOrEqual(-0.5);
    expect(r, at).toBeLessThanOrEqual(w + 0.5);
    expect(b, at).toBeLessThanOrEqual(h + 0.5);
  }
  expect(await overflows(page), `${tag}: battle`).toEqual([]);
  await snap(page, `battle-${tag}`);

  await winTwoStars(page);
  const reward = page.locator('.sw-run[data-screen="reward"]');
  const go = page.locator('.sw-panel').getByRole('button').first();
  for (let k = 0; k < 40 && !(await reward.isVisible()); k++) {
    if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
    await page.waitForTimeout(500);
  }
  await expect(reward).toBeVisible();
  await expect(page.getByTestId('run-continue')).toBeVisible();
  // The stars pop in one by one and the unlock pips tick after them.
  await page.waitForTimeout(2500);
  await settled(page);
  await snap(page, `reward-${tag}`);
  await whole(page, '[data-testid="run-continue"]', w, h, `${tag}: reward`);
  // The whole card shows: no line of it waits under a scroll.
  await noScroll(page, `${tag}: reward`, '.sw-run__center');
  const [card, cont] = await Promise.all([
    rect(page, '.sw-run__win'),
    rect(page, '[data-testid="run-continue"]'),
  ]);
  expect(card![3], `${tag}: the card ends above Continue`).toBeLessThanOrEqual(cont![1] + 0.5);
  expect(await overflows(page), `${tag}: reward`).toEqual([]);
}

const VIEWS = [
  [1180, 700, 'iPad landscape, Safari bars'],
  [1024, 680, '10" iPad landscape'],
  [1366, 900, 'iPad Pro landscape'],
  [820, 1100, 'iPad upright'],
] as const;

for (const [width, height, name] of VIEWS) {
  const size = `${width}x${height}`;
  test.describe(`${size} (${name})`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test(`${size}: title and its panels, then the daily and its result card`, async ({ page }) => {
      test.setTimeout(240_000);
      await returning(page, DEV_URL);
      for (const id of ['start', 'daily', 'how-to-play', 'title-settings']) {
        await whole(page, `[data-testid="${id}"]`, width, height, 'title');
      }
      expect(await overflows(page), 'title').toEqual([]);
      await snap(page, `title-${size}`);

      for (const p of [
        { opener: 'how-to-play', panel: 'howto', done: 'howto-next' },
        { opener: 'title-settings', panel: 'settings', done: 'set-done' },
        { opener: 'battles', panel: 'battle-list', done: 'battle-list-done' },
        { opener: 'title-records', panel: 'records', done: 'records-done' },
      ]) {
        await page.getByTestId(p.opener).click();
        await expect(page.getByTestId(p.panel)).toBeVisible();
        await settled(page);
        await whole(page, `[data-testid="${p.done}"]`, width, height, p.panel);
        expect(await overflows(page), p.panel).toEqual([]);
        await snap(page, `${p.panel}-${size}`);
        await page.getByTestId(p.done).click();
        await expect(page.getByTestId(p.panel)).toHaveCount(0);
      }

      await page.getByTestId('daily').click();
      await intoBattle(page);
      await winTwoStars(page);
      await expect(page.getByTestId('daily-card')).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      await settled(page);
      await snap(page, `daily-result-${size}`);
      await whole(page, '[data-testid="result-continue"]', width, height, 'daily result');
      await noScroll(page, 'daily result', '[data-testid="daily-result"]');
      expect(await overflows(page), 'daily result').toEqual([]);
    });

    test(`${size}: a first battle and its reward card, Normal text`, async ({ page }) => {
      test.setTimeout(180_000);
      await boot(page, DEV_URL);
      await page.getByTestId('start').click();
      await battleThenReward(page, width, height, `${size}-normal-en`);
    });

    test(`${size}: the reward card at Larger text, in Spanish`, async ({ page }) => {
      test.setTimeout(180_000);
      await boot(page, `${DEV_URL}?lang=es`);
      await page.getByTestId('title-settings').click();
      await page.getByTestId('set-text-larger').click();
      await page.getByTestId('set-done').click();
      await expect(page.getByTestId('settings')).toHaveCount(0);
      await page.getByTestId('start').click();
      await battleThenReward(page, width, height, `${size}-larger-es`);
    });

    test(`${size}: the run's other screens`, async ({ page }) => {
      test.setTimeout(120_000);
      await boot(page, `${DEV_URL}?scene=run&seed=1`);
      await page.waitForFunction(() => (window as unknown as Win).__swRun != null);
      for (const jump of ['chooseRegion', 'bossReward', 'upgrade', 'page', 'won', 'lost']) {
        await page.evaluate((j) => (window as unknown as Win).__swRun.jump(j), jump);
        await page.waitForTimeout(1200);
        await settled(page);
        await snap(page, `run-${jump}-${size}`);
        // The screen's lit button: Set out, Continue, Back, New run. The upgrade screen has none:
        // its cards are the choice, with Save it for later under them.
        if (jump === 'upgrade') {
          await whole(page, '.sw-run .sw-run__foot button', width, height, jump);
          const last = await page.evaluate(() => {
            const picks = [...document.querySelectorAll('.sw-run .sw-run__pick')];
            const r = picks.at(-1)?.getBoundingClientRect();
            return r ? [picks.length, r.top, r.bottom] : null;
          });
          expect(last, 'upgrade: its cards are shown').not.toBeNull();
          expect(last![0], 'upgrade: three cards').toBe(3);
          expect(last![2], 'upgrade: the last card is on screen').toBeLessThanOrEqual(height + 0.5);
        } else {
          await whole(page, '.sw-run .sw-run__foot .sw-btn', width, height, jump);
        }
        await noScroll(page, jump);
        expect(await overflows(page), jump).toEqual([]);
      }
    });
  });

  test.describe(`${size} (${name}), story and intro cards`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      storySeen: false,
      introsSeen: false,
    });

    test(`${size}: the story card and a Drowned intro card`, async ({ page }) => {
      test.setTimeout(120_000);
      await boot(page, DEV_URL);
      await page.getByTestId('start').click();
      await expect(page.getByTestId('story')).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(800);
      await settled(page);
      await snap(page, `story-${size}`);
      await whole(page, '[data-testid="story-skip"]', width, height, 'story');
      expect(await overflows(page), 'story').toEqual([]);
      await page.getByTestId('story-skip').click();
      // The first Drowned's card comes as they rise, when the calm first turn ends.
      const inBattle = () =>
        page.evaluate(
          () => (window as unknown as { __sw?: { battle?: unknown } }).__sw?.battle != null,
        );
      for (let k = 0; k < 40 && !(await inBattle()); k++) {
        for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
          const x = page.getByTestId(id);
          if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
        }
        await page.waitForTimeout(500);
      }
      await pastCalm(page);
      const intro = page.getByTestId('intro-card');
      await expect(intro).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(600);
      await settled(page);
      await snap(page, `intro-${size}`);
      await whole(page, '[data-testid="intro-go"]', width, height, 'intro card');
      expect(await overflows(page), 'intro card').toEqual([]);
    });
  });
}
