/**
 * hook28: what pulls a player back.
 *
 *  1. The daily streak on the title: a flame and the day count on the Daily button, on a fake
 *     clock. Played yesterday, not today: an ember, and the line under the name says to play
 *     today. Played today: lit. A whole day missed: gone (the streak starts over).
 *  2. "One more": the Battles list and a run's end name one concrete next step (the cheapest star
 *     still to earn) with one button that replays that battle.
 *  3. "New best!": a replay that earns a star the record did not hold lands it later and louder.
 *     Reduced motion keeps the words and drops the motion.
 *  4. Gust's first fall of a battle says OFF THE EDGE! (the slow-down and the sting are unit
 *     tested in src/render/hook28.test.ts).
 *  5. The Daily result says "Come back tomorrow" with the streak and what is at stake.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HOOK28_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  copy,
  DEV_URL,
  frames,
  pastCalm,
  screen,
  skipPlaybackUntil,
} from './helpers';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
    keep(state: GameState): void;
  };
  __swOverflows(): unknown[];
}

test.afterEach(() => setActiveLocale(null));

const tid = (page: Page, id: string) => page.getByTestId(id);
const SHOTS = process.env.HOOK28_SHOTS;

async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 844, height: 390 };

/** A finished squall on `date` (the record keeps one per UTC day). */
const day = (date: string, won = true) => ({
  attempts: 1,
  firstWon: won,
  best: {
    date,
    mapId: 'the-spit',
    won,
    reason: won ? 'survived' : 'glassEmpty',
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

const dailyRecord = (...dates: string[]) => ({
  version: 1,
  days: Object.fromEntries(dates.map((d) => [d, day(d)])),
});

/** A player past the tutorial, with `slots` in the save (slot name → data). */
async function seeded(page: Page, url: string, slots: Record<string, unknown>): Promise<void> {
  await boot(page, url);
  await page.evaluate((slots) => {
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
    for (const [slot, d] of Object.entries(slots))
      localStorage.setItem(`thunderclap:squallwright:${slot}`, env(d));
  }, slots);
  await boot(page, url);
}

/** Every part of `id` is on screen. */
async function onScreen(page: Page, id: string, vp: { width: number; height: number }) {
  const box = await tid(page, id).boundingBox();
  expect(box, id).not.toBeNull();
  expect(box!.x, id).toBeGreaterThanOrEqual(0);
  expect(box!.y, id).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, id).toBeLessThanOrEqual(vp.width);
  expect(box!.y + box!.height, id).toBeLessThanOrEqual(vp.height);
  return box!;
}

/** Deploy, then clear the shore clean (every goal met) and let the rules end the battle. */
async function winClean(page: Page): Promise<void> {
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
  await pastCalm(page);
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    s.stats.housesHit = 0;
    if (s.bonus) {
      const { failed: _failed, ...bonus } = s.bonus;
      s.bonus = { ...bonus, done: true };
    }
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      return b?.state().battle?.phase === 'won';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
}

// 1. The daily streak, on a fake clock ---------------------------------------------------------

for (const vp of [PHONE, WIDE, { width: 360, height: 640 }]) {
  test.describe(`daily streak on the title at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, isMobile: true, hasTouch: true });

    test('an ember at risk, a flame when safe, gone after a missed day', async ({ page }) => {
      test.setTimeout(90_000);
      // Noon UTC on the 27th; the 25th and 26th are played.
      await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
      await seeded(page, DEV_URL, { daily: dailyRecord('2026-12-25', '2026-12-26') });
      const badge = tid(page, 'title-streak');
      await expect(badge).toBeVisible();
      await expect(badge).toHaveAttribute('data-days', '2');
      await expect(badge).toHaveAttribute('data-state', 'risk');
      await expect(badge).toHaveText('2'); // literal: the day count
      const days2 = copy('hook.streak.days', { n: 2 });
      await expect(tid(page, 'streak-risk')).toHaveText(copy('hook.streak.risk', { days: days2 }));
      await expect(tid(page, 'daily')).toHaveAttribute(
        'aria-label',
        new RegExp(copy('hook.streak.ariaRisk', { days: days2 }).replace(/[.]/g, '\\.')),
      );
      await onScreen(page, 'title-streak', vp);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `title-streak-risk-${vp.width}x${vp.height}`);

      // Today's squall played: safe, three days, and the tagline is the game's own again.
      await seeded(page, DEV_URL, {
        daily: dailyRecord('2026-12-25', '2026-12-26', '2026-12-27'),
      });
      await expect(badge).toHaveAttribute('data-days', '3');
      await expect(badge).toHaveAttribute('data-state', 'safe');
      await expect(tid(page, 'streak-risk')).toHaveCount(0);
      await expect(tid(page, 'daily')).toHaveAttribute(
        'aria-label',
        new RegExp(
          copy('hook.streak.ariaSafe', { days: copy('hook.streak.days', { n: 3 }) }).replace(
            /[.]/g,
            '\\.',
          ),
        ),
      );
      await onScreen(page, 'title-streak', vp);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `title-streak-safe-${vp.width}x${vp.height}`);

      // The same save a minute past midnight UTC: the day has turned, the streak is at risk.
      await page.clock.setFixedTime(new Date('2026-12-28T00:01:00Z'));
      await boot(page, DEV_URL);
      await expect(badge).toHaveAttribute('data-days', '3');
      await expect(badge).toHaveAttribute('data-state', 'risk');

      // A whole day missed (the 28th never played): it starts over. No flame, no warning.
      await page.clock.setFixedTime(new Date('2026-12-29T09:00:00Z'));
      await boot(page, DEV_URL);
      await expect(tid(page, 'daily')).toBeVisible();
      await expect(badge).toHaveCount(0);
      await expect(tid(page, 'streak-risk')).toHaveCount(0);
    });
  });
}

test.describe('daily streak, in Spanish', () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

  test('the at-risk line and the button name are Spanish', async ({ page }) => {
    setActiveLocale('es');
    await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
    await seeded(page, `${DEV_URL}?lang=es`, { daily: dailyRecord('2026-12-26') });
    const days = copy('hook.streak.days', { n: 1 });
    expect(days).toBe('1 día'); // literal: the Spanish plural's singular
    await expect(tid(page, 'title-streak')).toHaveAttribute('data-days', '1');
    await expect(tid(page, 'streak-risk')).toHaveText(copy('hook.streak.risk', { days }));
    expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    await snap(page, 'title-streak-risk-es-390x844');
  });
});

// 2 and 3. One more, then New best -------------------------------------------------------------

/** Two stars on the Weir, its bonus still to earn: the cheapest star in the record. */
const BATTLES = { version: 1, best: { weir: 2 }, met: { weir: ['houses'] } };

test.describe('one more, then a new best', () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

  for (const lang of ['en', 'es'] as const) {
    test(`${lang}: the Battles list names the next star; replaying it lands "New best!"`, async ({
      page,
    }) => {
      test.setTimeout(150_000);
      if (lang === 'es') setActiveLocale('es');
      await seeded(page, lang === 'es' ? `${DEV_URL}?lang=es` : DEV_URL, { battles: BATTLES });
      await tid(page, 'battles').click();
      const card = tid(page, 'one-more');
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute('data-map', 'weir');
      // 2 stars held, the first unlock at 6: four to go.
      await expect(card).toContainText(copy('hook.oneMore.kicker'));
      await expect(card).toContainText('4 ★'); // literal: the stars still needed
      // literal: the map's name in each language
      await expect(card.locator('.sw-onemore__title')).toHaveText(
        lang === 'es' ? /El Azud/ : /Weir/,
      );
      await expect(card.locator('.sw-onemore__goal')).toHaveText(/^★ \S+/);
      const box = await onScreen(page, 'one-more', PHONE);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await snap(page, `battles-one-more-${lang}-390x844`);

      // One tap replays that battle.
      await card.click();
      await expect(screen(page, 'battle')).toBeAttached();
      await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
      expect(
        await page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.mapId),
      ).toBe('weir');
      await winClean(page);

      // Three stars where the record held two: the third is the new one, and the pill says +1.
      const pill = tid(page, 'new-best');
      await expect(pill).toBeVisible({ timeout: 20_000 });
      await expect(pill).toContainText(copy('levels.newBest'));
      await expect(pill).toContainText(copy('hook.newBest.gain', { n: 1 }));
      await expect(page.locator('.sw-result')).toHaveAttribute('data-newbest', '1');
      const fresh = page.locator('.sw-result__star[data-new]');
      await expect(fresh).toHaveCount(1);
      // It lands later than the stars already held (its own, longer animation).
      const anim = await fresh.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { name: cs.animationName, delay: Number.parseFloat(cs.animationDelay) };
      });
      expect(anim.name).toBe('sw-newbest-star');
      expect(anim.delay).toBeGreaterThan(0.5);
      await animationsDone(page);
      await onScreen(page, 'new-best', PHONE);
      await onScreen(page, 'replay-again', PHONE);
      await snap(page, `replay-new-best-${lang}-390x844`);
    });
  }

  test('reduced motion: "New best!" keeps its words and drops the motion', async ({ page }) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seeded(page, DEV_URL, { battles: BATTLES });
    await tid(page, 'battles').click();
    await tid(page, 'one-more').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
    await winClean(page);
    const pill = tid(page, 'new-best');
    await expect(pill).toBeVisible({ timeout: 20_000 });
    await expect(pill).toContainText(copy('hook.newBest.gain', { n: 1 }));
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('.sw-result__star[data-new], [data-testid="new-best"]')].map(
        (el) => getComputedStyle(el).animationName,
      ),
    );
    expect(names).toEqual(['none', 'none']);
  });
});

for (const vp of [PHONE, WIDE]) {
  test.describe(`one more at a run's end, ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, isMobile: true, hasTouch: true });

    test('a lost run offers one next step, and its button replays that battle', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await seeded(page, DEV_URL, { battles: BATTLES });
      // A run saved on its lost screen (the dev probe stages it).
      await page.getByRole('button', { name: copy('title.start') }).click();
      await expect(screen(page, 'run').or(screen(page, 'battle'))).toBeAttached();
      if (await screen(page, 'run').count()) {
        await page.locator('[data-testid^="run-region-"]:enabled').first().click();
        await tid(page, 'run-set-out').click();
      }
      await expect(screen(page, 'battle')).toBeAttached();
      await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
      await page.evaluate(() => {
        const w = window as unknown as Win;
        const s = structuredClone(w.__sw.battle!.state());
        s.battle!.phase = 'lost';
        s.run!.stage = 'lost';
        w.__sw.keep(s);
      });
      await boot(page, DEV_URL);
      await tid(page, 'continue').click();
      await expect(tid(page, 'run-lost')).toBeVisible();

      const card = tid(page, 'one-more');
      await expect(card).toBeVisible({ timeout: 15_000 });
      await expect(card).toHaveAttribute('data-map', 'weir');
      await expect(card).toContainText('4 ★'); // literal: the stars still needed
      await animationsDone(page);
      const box = await onScreen(page, 'one-more', vp);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await onScreen(page, 'run-quit', vp);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `run-lost-one-more-${vp.width}x${vp.height}`);

      await card.click();
      await expect(screen(page, 'battle')).toBeAttached();
      await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
      expect(
        await page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.mapId),
      ).toBe('weir');
    });
  });
}

// 4. Gust's signature moment -------------------------------------------------------------------

test.describe("Gust's first fall", () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

  test('the first Drowned blown off the board is called OFF THE EDGE!, on screen', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await seeded(page, DEV_URL, {});
    let cast: Action | null = null;
    for (const map of ['the-spit', 'sluice', 'the-cut', 'blowhole']) {
      // flake30: a fresh save from the title, so the last map's battle (still being fought)
      // does not resume in place of this one.
      await seeded(page, DEV_URL, {});
      await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=28`);
      await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
      await page.waitForFunction(
        () => {
          const b = (window as unknown as Win).__sw.battle!;
          if (b.busy()) {
            b.skip();
            return false;
          }
          const s = b.state().battle;
          if (s?.phase === 'deploy') {
            const a = b.legal()[0];
            if (a) b.dispatch(a);
            return false;
          }
          return s?.phase === 'player';
        },
        undefined,
        { timeout: 60_000, polling: 100 },
      );
      await pastCalm(page);
      // A move (or none) then a Gust cast that sends a Drowned over an edge or into a chasm.
      const line = await page.evaluate(async () => {
        const { loadContent } = (await import('/src/content/index.ts' as string)) as {
          loadContent(): unknown;
        };
        const { createRules } = (await import('/src/rules/index.ts' as string)) as {
          createRules(c: unknown): {
            applyAction(
              s: GameState,
              a: Action,
            ): { state: GameState; events: { type: string; unit?: string }[] };
            legalActions(s: GameState): Action[];
          };
        };
        const rules = createRules(loadContent());
        const s0 = (window as unknown as Win).__sw.battle!.state();
        const foe = (s: GameState, id?: string) =>
          s.battle?.units.find((u) => u.id === id)?.side === 'drowned';
        const moves = rules.legalActions(s0).filter((a) => a.type === 'move');
        for (const mv of [null, ...moves]) {
          const s1 = mv ? rules.applyAction(s0, mv).state : s0;
          for (const a of rules.legalActions(s1)) {
            if (a.type !== 'ability' || a.ability !== 'gust') continue;
            const ev = rules.applyAction(s1, a).events;
            if (ev.some((e) => e.type === 'fall' && foe(s1, e.unit))) return { mv, a };
          }
        }
        return null;
      });
      if (!line) continue;
      if (line.mv) {
        await page.evaluate((mv) => (window as unknown as Win).__sw.battle!.dispatch(mv), line.mv);
        await page.waitForFunction(() => {
          const b = (window as unknown as Win).__sw.battle!;
          if (b.busy()) b.skip();
          return !b.busy();
        });
      }
      cast = line.a;
      break;
    }
    expect(cast, 'a Gust cast that drops a Drowned').not.toBeNull();
    await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), cast!);
    const word = page.locator('.sw-pop:not([hidden])', { hasText: copy('hook.moment.overEdge') });
    await expect(word).toBeVisible({ timeout: 10_000 });
    const box = await word.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= PHONE.width).toBe(true);
    await snap(page, 'gust-off-the-edge-390x844');
  });
});

// 5. The Daily result ---------------------------------------------------------------------------

test.describe('the Daily result says come back tomorrow', () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

  test('with the streak, what tomorrow makes it, what is at stake and the wait', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // 18:30 UTC on the 27th: the next squall is 5 h 30 min away. Two days played before today.
    await page.clock.setFixedTime(new Date('2026-12-27T18:30:00Z'));
    await seeded(page, `${DEV_URL}?bot=1`, { daily: dailyRecord('2026-12-25', '2026-12-26') });
    await tid(page, 'daily').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await skipPlaybackUntil(page, '[data-testid="daily-card"]', { timeout: 240_000 });
    const line = tid(page, 'daily-comeback');
    await expect(line).toBeVisible();
    await expect(line).toHaveAttribute('data-days', '3');
    await expect(line).toContainText(
      copy('hook.streak.title', { days: copy('hook.streak.days', { n: 3 }) }),
    );
    await expect(line).toContainText(copy('hook.streak.comeBack', { n: 4 }));
    await expect(line).toContainText(copy('hook.streak.stake'));
    await expect(line).toContainText(copy('hook.streak.nextIn', { h: 5, m: 30 }));
    await onScreen(page, 'daily-comeback', PHONE);
    // Every control still on screen.
    for (const b of await page.locator('.sw-result button:visible').all()) {
      const r = await b.boundingBox();
      expect(r && r.y + r.height <= PHONE.height && r.height >= 44).toBe(true);
    }
    await snap(page, 'daily-come-back-390x844');

    // Back on the title the flame is lit: three days, safe until tomorrow.
    // (A fresh load without the bot: a bot's title shows no streak, it is not the player's.)
    await boot(page, DEV_URL);
    await expect(screen(page, 'title')).toBeAttached();
    await expect(tid(page, 'title-streak')).toHaveAttribute('data-days', '3');
    await expect(tid(page, 'title-streak')).toHaveAttribute('data-state', 'safe');
  });
});
