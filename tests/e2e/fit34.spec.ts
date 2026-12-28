/**
 * fit34 (panel23i-b): four layout faults, each checked by geometry on a path a player takes
 * (Settings → Larger text and colour-blind marks from the title, then play; no stored settings).
 *
 *  1. 667x375, Spanish, Larger: End turn's second line lay over Hint. No control covers another,
 *     and the page's own overflow report now says so when one does.
 *  2. Same phone: the run's result card kept Continue 9 px off the bottom.
 *  3. Same phone, Spanish and English: the title's name was cut at the top and the "How to play"
 *     and "Settings" pills lay over the buttons, and over "Start over?".
 *  4. 360x640, Larger: the daily result card put Continue under the fold.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to FIT34_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): string[];
}
type Rect = [left: number, top: number, right: number, bottom: number];

const SHOTS = process.env.FIT34_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await frames(page);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Win).__swOverflows().map(String));

/** The boxes of every shown element that matches, in CSS px. */
function rects(page: Page, sel: string): Promise<Rect[]> {
  return page.evaluate(
    (s) =>
      [...document.querySelectorAll<HTMLElement>(s)]
        .filter((e) => e.getClientRects().length > 0)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom] as [number, number, number, number];
        }),
    sel,
  );
}
const apart = (a: Rect, b: Rect): boolean =>
  a[2] <= b[0] + 0.5 || b[2] <= a[0] + 0.5 || a[3] <= b[1] + 0.5 || b[3] <= a[1] + 0.5;
function onScreen(r: Rect, width: number, height: number, what: string): void {
  expect(r[0], `${what} left`).toBeGreaterThanOrEqual(-0.5);
  expect(r[1], `${what} top`).toBeGreaterThanOrEqual(-0.5);
  expect(r[2], `${what} right`).toBeLessThanOrEqual(width + 0.5);
  expect(r[3], `${what} bottom`).toBeLessThanOrEqual(height + 0.5);
}

/** The title, then Settings → Larger text and colour-blind marks, as a player sets them. */
async function titleLarger(page: Page, lang: string): Promise<void> {
  await boot(page, `${DEV_URL}?lang=${lang}`);
  await page.getByTestId('title-settings').click();
  await page.getByTestId('set-text-larger').click();
  await page.getByTestId('set-cb-on').click();
  await page.getByTestId('set-done').click();
  await expect(page.getByTestId('settings')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.swText)).toBe('130');
  await settled(page);
}

/** Through the set-out screens and any story card, as a player taps them, to a turn to play. */
async function intoBattle(page: Page): Promise<void> {
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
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
  await settled(page);
}

/** The shore is cleared with the bonus missed (a 2★ win, the tallest common card), then a move. */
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

/** The title's name is whole, and its corner pills and links touch nothing in the middle. */
async function titleClear(page: Page, width: number, height: number, what: string) {
  await settled(page);
  const [name] = await rects(page, '.sw-title__name');
  const [tag] = await rects(page, '.sw-title__tag');
  onScreen(name!, width, height, `${what}: the name`);
  onScreen(tag!, width, height, `${what}: the tagline`);
  const corner = await rects(page, '.sw-title__corner > *');
  expect(corner.length, what).toBeGreaterThanOrEqual(2);
  const middle = await rects(
    page,
    '.sw-title__actions button, .sw-title__actions a, .sw-title__ask',
  );
  expect(middle.length, what).toBeGreaterThanOrEqual(2);
  for (const c of corner) {
    onScreen(c, width, height, `${what}: a corner control`);
    expect(c[3] - c[1], `${what}: corner control height`).toBeGreaterThanOrEqual(43.5);
    for (const m of middle) {
      onScreen(m, width, height, `${what}: a middle control`);
      expect(apart(c, m), `${what}: corner ${c.map(Math.round)} vs ${m.map(Math.round)}`).toBe(
        true,
      );
    }
  }
  expect(await overflows(page), what).toEqual([]);
}

test.describe('667x375 landscape, Larger text, colour-blind marks', () => {
  const [width, height] = [667, 375];
  test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

  for (const lang of ['es', 'en'] as const) {
    test(`${lang}: title, first battle, result card and "Start over?" all fit`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await titleLarger(page, lang);
      await titleClear(page, width, height, 'fresh title');
      await snap(page, `title-fresh-${lang}-667x375-larger`);

      // 1. The battle: Hint and End turn are apart, and no control covers another.
      await page.getByTestId('start').click();
      await intoBattle(page);
      const [hint] = await rects(page, '.sw-ctl__hint');
      const end = await rects(page, '.sw-end button');
      expect(hint, 'Hint is shown').toBeDefined();
      expect(end.length).toBeGreaterThan(0);
      for (const e of end) expect(apart(hint!, e), `Hint ${hint} vs End ${e}`).toBe(true);
      for (const b of await rects(page, '.sw-ctl button, .sw-end button')) {
        onScreen(b, width, height, 'a battle control');
      }
      expect(await overflows(page)).toEqual([]);
      // What a tap on Hint's middle lands on is Hint.
      const hit = await page.evaluate(() => {
        const h = document.querySelector<HTMLElement>('.sw-ctl__hint')!;
        const r = h.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return at != null && h.contains(at);
      });
      expect(hit).toBe(true);
      await snap(page, `battle-${lang}-667x375-larger`);

      // The report itself: a control laid over Hint is named, and is gone when it is.
      await page.evaluate(() => {
        const h = document.querySelector<HTMLElement>('.sw-ctl__hint')!;
        const r = h.getBoundingClientRect();
        const b = document.createElement('button');
        b.id = 'fit34-cover';
        b.textContent = 'x';
        b.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 30}px;top:${r.top + r.height / 2 - 30}px;width:60px;height:60px;z-index:99999;`;
        document.body.append(b);
      });
      const seen = await overflows(page);
      expect(seen.some((l) => l.includes('sw-ctl__hint') && l.includes('covered by'))).toBe(true);
      await page.evaluate(() => document.getElementById('fit34-cover')?.remove());
      expect(await overflows(page)).toEqual([]);

      // 2. The result card (2★, with its "Next time" line): Continue is whole on screen.
      await winTwoStars(page);
      const reward = page.locator('.sw-run[data-screen="reward"]');
      const go = page.locator('.sw-panel').getByRole('button').first();
      for (let k = 0; k < 40 && !(await reward.isVisible()); k++) {
        if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
        await page.waitForTimeout(500);
      }
      await expect(reward).toBeVisible();
      const cont = page.getByTestId('run-continue');
      await expect(cont).toBeVisible();
      await page.waitForTimeout(1500);
      await settled(page);
      const [cb] = await rects(page, '[data-testid="run-continue"]');
      onScreen(cb!, width, height, 'the result card Continue');
      expect(cb![3] - cb![1]).toBeGreaterThanOrEqual(43.5);
      expect(await overflows(page)).toEqual([]);
      await snap(page, `result-${lang}-667x375-larger`);

      // 3. Back at the title with a run saved (the game opened again), then "Start over?".
      await boot(page, `${DEV_URL}?lang=${lang}`);
      await expect(page.getByTestId('continue')).toBeVisible();
      await titleClear(page, width, height, 'title with a run');
      await snap(page, `title-run-${lang}-667x375-larger`);
      await page.getByTestId('start').click();
      await expect(page.getByTestId('new-run-confirm')).toBeVisible();
      await titleClear(page, width, height, 'title asking "Start over?"');
      for (const id of ['new-run-keep', 'new-run-confirm', 'continue']) {
        const [r] = await rects(page, `[data-testid="${id}"]`);
        onScreen(r!, width, height, id);
      }
      await snap(page, `title-confirm-${lang}-667x375-larger`);
    });
  }
});

for (const [width, height, lang] of [
  [360, 640, 'en'],
  [360, 640, 'es'],
  [667, 375, 'es'],
] as const) {
  test.describe(`daily result card at ${width}x${height}, Larger text, ${lang}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('Continue is whole on screen with nothing to scroll', async ({ page }) => {
      test.setTimeout(180_000);
      await titleLarger(page, lang);
      await page.getByTestId('daily').click();
      await intoBattle(page);
      await winTwoStars(page);
      await expect(page.getByTestId('daily-card')).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      await settled(page);
      const [cont] = await rects(page, '[data-testid="result-continue"]');
      onScreen(cont!, width, height, 'Continue');
      expect(cont![3] - cont![1]).toBeGreaterThanOrEqual(43.5);
      for (const id of ['daily-copy', 'daily-share', 'daily-legend', 'daily-comeback']) {
        const [r] = await rects(page, `[data-testid="${id}"]`);
        if (r) onScreen(r, width, height, id);
      }
      // The card fits its room: nothing is under the fold, so no "more below" cue shows.
      const room = await page.evaluate(() => {
        const d = document.querySelector<HTMLElement>('[data-testid="daily-result"]')!;
        return { over: d.scrollHeight - d.clientHeight, more: d.hasAttribute('data-more') };
      });
      expect(room.over).toBeLessThanOrEqual(1);
      expect(room.more).toBe(false);
      expect(await overflows(page)).toEqual([]);
      await snap(page, `daily-${lang}-${width}x${height}-larger`);
    });
  });
}

test.describe('daily result card on the shortest landscape phone (640x360), Larger, es', () => {
  test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  test('Continue stays on screen and a cue says the card goes on', async ({ page }) => {
    test.setTimeout(180_000);
    await titleLarger(page, 'es');
    await page.getByTestId('daily').click();
    await intoBattle(page);
    await winTwoStars(page);
    await expect(page.getByTestId('daily-card')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await settled(page);
    const [cont] = await rects(page, '[data-testid="result-continue"]');
    onScreen(cont!, 640, 360, 'Continue');
    const d = page.getByTestId('daily-result');
    const over = await d.evaluate((e) => e.scrollHeight - e.clientHeight);
    // Whenever something is under the fold the cue is on, and it goes at the end of the card.
    expect(await d.evaluate((e) => e.hasAttribute('data-more'))).toBe(over > 4);
    await d.evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await frames(page);
    expect(await d.evaluate((e) => e.hasAttribute('data-more'))).toBe(false);
    expect(await overflows(page)).toEqual([]);
    await snap(page, 'daily-es-640x360-larger');
  });
});

test.describe('title at 360x640, Larger text, es', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  test('with a run saved, "Start over?" leaves every control clear', async ({ page }) => {
    test.setTimeout(180_000);
    await titleLarger(page, 'es');
    await titleClear(page, 360, 640, 'fresh title');
    await page.getByTestId('start').click();
    await intoBattle(page);
    await boot(page, `${DEV_URL}?lang=es`);
    await expect(page.getByTestId('continue')).toBeVisible();
    await titleClear(page, 360, 640, 'title with a run');
    await page.getByTestId('start').click();
    await expect(page.getByTestId('new-run-confirm')).toBeVisible();
    await titleClear(page, 360, 640, 'title asking "Start over?"');
    await snap(page, 'title-confirm-es-360x640-larger');
    // Kept: the rows that stepped aside come back.
    await page.getByTestId('new-run-keep').click();
    await expect(page.getByTestId('new-run-confirm')).toHaveCount(0);
    await expect(page.getByTestId('continue')).toBeVisible();
    await titleClear(page, 360, 640, 'title after keeping the run');
  });
});

/**
 * The region map (found by the covered-button check itself): a marker's box lay over the next
 * marker's corner in Spanish, and at Larger text on a short phone the region card ran down under
 * Back and Set out. A player past the tutorial reaches it from New run.
 */
for (const [width, height] of [
  [360, 640],
  [667, 375],
  [390, 844],
] as const) {
  test.describe(`region map at ${width}x${height}, Larger text, es`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('each marker takes its own taps and the card stays above the buttons', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await boot(page, `${DEV_URL}?lang=es`);
      await page.evaluate(() => {
        const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
        localStorage.setItem(
          'thunderclap:squallwright:tutorial',
          env({
            version: 1,
            seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
            finished: true,
          }),
        );
      });
      await titleLarger(page, 'es');
      await page.getByTestId('start').click();
      await expect(page.getByTestId('run-set-out')).toBeVisible();
      await settled(page);
      await snap(page, `map-es-${width}x${height}-larger`);

      // A tap on a marker's dot, on its name, or just inside its name's corners is its own.
      const strays = await page.evaluate(() => {
        const bad: string[] = [];
        for (const m of document.querySelectorAll<HTMLElement>('.sw-run__marker')) {
          for (const part of ['.sw-run__dot', '.sw-run__mname']) {
            const r = (m.querySelector(part) as HTMLElement).getBoundingClientRect();
            const points = [
              [r.left + r.width / 2, r.top + r.height / 2],
              [r.left + 3, r.top + 3],
              [r.right - 3, r.top + 3],
              [r.left + 3, r.bottom - 3],
              [r.right - 3, r.bottom - 3],
            ];
            for (const [x, y] of points) {
              const hit = document.elementFromPoint(x as number, y as number);
              if (!hit || !m.contains(hit)) {
                bad.push(
                  `${m.dataset.testid} ${part} at ${Math.round(x as number)},${Math.round(y as number)}`,
                );
              }
            }
          }
        }
        return bad;
      });
      expect(strays).toEqual([]);
      for (const n of await rects(page, '.sw-run__mname')) onScreen(n, width, height, 'a map name');

      // The card ends above Back and Set out; if it scrolls inside, it says so.
      const [card] = await rects(page, '[data-testid="run-region-detail"]');
      expect(card).toBeDefined();
      for (const b of await rects(page, '.sw-run__foot button')) {
        onScreen(b, width, height, 'a foot button');
        expect(apart(card!, b), `card ${card} vs button ${b}`).toBe(true);
      }
      const d = page.getByTestId('run-region-detail');
      const over = await d.evaluate((e) => e.scrollHeight - e.clientHeight);
      expect(await d.evaluate((e) => e.hasAttribute('data-more'))).toBe(over > 4);
      await d.evaluate((e) => e.scrollTo(0, e.scrollHeight));
      await frames(page);
      expect(await d.evaluate((e) => e.hasAttribute('data-more'))).toBe(false);
      expect(await overflows(page)).toEqual([]);

      // Picking the far marker by its name picks that region.
      await page.locator('[data-testid="run-region-gale-cliffs"] .sw-run__mname').tap();
      await expect(page.getByTestId('run-region-gale-cliffs')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(await overflows(page)).toEqual([]);
    });
  });
}
