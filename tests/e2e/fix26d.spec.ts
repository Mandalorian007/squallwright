/**
 * fix26d (panel23d): a won replay's result shows the stars' progress to the next unlock, as a
 * run's first clear does ("★ 3/6 to unlock Hoarfrost"), in English and in Spanish. 390x844.
 *
 * A veteran with one 1-star win on the Weir replays it from the Battles list and wins it clean
 * (the dev probe clears the shore, then one legal move lets the rules end it): 3 stars in all,
 * the first unlock at 6.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/fix26d/.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, copyStart, DEV_URL, pastCalm, screen, shot } from './helpers';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
  };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.afterEach(() => setActiveLocale(null));

const tid = (page: Page, id: string) => page.getByTestId(id);

async function veteran(page: Page, url: string): Promise<void> {
  await boot(page, url);
  await page.evaluate(() => {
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
    localStorage.setItem(
      'thunderclap:squallwright:battles',
      env({ version: 1, best: { weir: 1 } }),
    );
  });
  await boot(page, url);
}

/** Win the battle on screen clean: deploy, clear the shore, one move. */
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

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: a won replay's result shows the progress to the next unlock`, async ({ page }) => {
    test.setTimeout(150_000);
    if (lang === 'es') setActiveLocale('es');
    const url = lang === 'es' ? `${DEV_URL}?lang=es` : DEV_URL;
    await veteran(page, url);
    await expect(tid(page, 'title-stars')).toHaveAttribute('data-stars', '1');
    await tid(page, 'battles').click();
    await tid(page, 'battle-weir').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await winClean(page);

    const best = tid(page, 'replay-best');
    await expect(best).toBeVisible({ timeout: 20_000 });
    await expect(best).toHaveAttribute('data-best', '3');
    const line = tid(page, 'replay-unlock-next');
    await expect(line).toBeVisible();
    await expect(line).toHaveText(copyStart('flow.reward.unlockNext', { got: 3, need: 6 }));
    await expect(line).toContainText('3/6'); // literal: the numbers the copy is filled with
    // It sits between the result's lines and its buttons, all of it on screen.
    const box = await line.boundingBox();
    const again = await tid(page, 'replay-again').boundingBox();
    expect(box && again && box.y + box.height <= again.y).toBe(true);
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
    await animationsDone(page);
    await shot(page, `fix26d/replay-unlock-${lang}-390x844`);
  });
}

// fix26d (panel23d p7): Daily #13 opens on two named spawn marks; at 390 px the right one (on
// the board's right corner) shrank to 3 px letters to keep off the screen side. It now keeps
// most of its size (sliding the last few px in) and its words stay whole on screen.
for (const [width, height] of [
  [360, 780],
  [390, 844],
  [430, 932],
] as const) {
  test(`Daily #13's spawn words stay readable and on screen at ${width}x${height}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.clock.install({ time: new Date('2026-12-27T12:00:00Z') });
    await page.setViewportSize({ width, height });
    await veteran(page, DEV_URL);
    await page.getByTestId('daily').click();
    await expect(page.getByTestId('daily-tag')).toBeVisible();
    await page.waitForFunction(
      () => {
        const b = (window as unknown as Win).__sw.battle;
        return !!b && !b.busy() && b.state().battle?.phase === 'player';
      },
      undefined,
      { timeout: 60_000, polling: 100 },
    );
    const words = page.locator('.sw-bdg--spawn:not([hidden])');
    await expect(words).toHaveCount(2);
    await animationsDone(page);
    const lines = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sw-bdg--spawn:not([hidden])')].map((el) => {
        const r = el.querySelector('span')!.getBoundingClientRect();
        return { l: r.left, r: r.right, h: r.height };
      }),
    );
    const tallest = Math.max(...lines.map((s) => s.h));
    for (const s of lines) {
      expect(s.l).toBeGreaterThanOrEqual(2);
      expect(s.r).toBeLessThanOrEqual(width - 2);
      // Neither label is shrunk far below the other (it was 63 % at 390 px).
      expect(s.h / tallest).toBeGreaterThanOrEqual(0.8);
    }
    await shot(page, `fix26d/daily13-spawn-${width}x${height}`);
  });
}
