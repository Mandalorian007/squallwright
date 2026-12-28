/**
 * fix30a (panel23f-b).
 *
 *  1. Reduced motion, The Sluice's chasm drop: the "Bonus ★ earned" stamp never covers the big
 *     word it was earned by ("OFF THE EDGE!" showed only "OF"); both still show.
 *  2. Larger text at 390x844, en and es: the calm turn's line, the chasm bark and the earned ★✓
 *     pill are whole (nothing cut, nothing under the prompt bar).
 *  3. Spanish: the end-turn confirm ("¿Terminar turno?") fits its button.
 *  4. panel23f-a: the TEMPEST tag on The Cut shows whole beside the bonus pill.
 *  5. panel23f-a: in landscape, "Too easy? Try Tempest ›" is centred in the reward card.
 *  (The lapsed streak and the daily's Hint are vitest: src/game/daily/fix30a.test.ts.)
 *
 * No hub contact: the stubbed dev build only. Screenshots go to FIX30A_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, heroName, tapTile } from './helpers';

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
}
interface Setup {
  x: number;
  y: number;
  kind: 'drop' | 'shatter';
  ability: string;
  target: { x: number; y: number };
}
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

test.afterEach(() => setActiveLocale(null));
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.FIX30A_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
  await frames(page);
}

/** Settings and a finished tutorial, before the page's own code runs. */
async function prefs(page: Page, d: { motion?: string; text?: string }): Promise<void> {
  await page.addInitScript((set) => {
    const env = (v: unknown) => JSON.stringify({ v: 1, t: 1, d: v });
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      env({ motion: set.motion ?? 'auto', text: set.text ?? 'normal', haptics: true }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  }, d);
}

/** The Sluice (battle 2) on its calm turn, the board note gone. */
async function sluice(page: Page, lang: 'en' | 'es', map = 'sluice'): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=hero29&lang=${lang}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

const setupsOf = (page: Page): Promise<Setup[]> =>
  page.evaluate(async () => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): unknown;
    };
    const { setupsFor } = (await import('/src/scenes/setups.ts' as string)) as {
      setupsFor(r: unknown, s: GameState, l: Action[], u: string): Setup[];
    };
    const b = (window as unknown as Win).__sw.battle!;
    return setupsFor(createRules(loadContent()), b.state(), b.legal(), 'osric');
  });

const pickOsric = (page: Page) =>
  page.getByRole('button', { name: new RegExp(`^${heroName('osric')},`) }).click();

/** Osric to his gold tile, then the throw by hand, without waiting on the result. */
async function chasmDrop(page: Page): Promise<void> {
  if ((await help(page).textContent()) === copy('cues.boardNote'))
    await page.locator('.sw-read[data-help]').click();
  await pickOsric(page);
  const go = (await setupsOf(page))[0]!;
  await tapTile(page, [go.x, go.y]);
  await idle(page);
  await tapTile(page, [go.target.x, go.target.y]);
  const confirm = page.locator('button.sw-abil__confirm');
  await expect(confirm).toBeVisible();
  await confirm.tap();
}

/** Every frame, the boxes of the big word and the stamp while each is on screen. */
async function watchWordAndStamp(page: Page, word: string): Promise<void> {
  await page.evaluate((w) => {
    const out: { word: Box | null; stamp: Box | null }[] = [];
    (window as unknown as { __fx30: typeof out }).__fx30 = out;
    const box = (el: Element | null): Box | null => {
      if (!el || (el as HTMLElement).hidden) return null;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05)
        return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const tick = () => {
      const pop = [...document.querySelectorAll('.sw-pop:not([hidden])')].find(
        (e) => e.textContent === w,
      );
      out.push({ word: box(pop ?? null), stamp: box(document.querySelector('.sw-bonus-stamp')) });
      if (out.length < 600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, word);
}

for (const lang of ['en', 'es'] as const) {
  test.describe(`reduced motion, ${lang}`, () => {
    test('the bonus stamp waits for OFF THE EDGE! and never covers it', async ({ page }) => {
      test.setTimeout(120_000);
      if (lang === 'es') setActiveLocale('es');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await prefs(page, { motion: 'reduce' });
      await sluice(page, lang);
      const word = copy('hook.moment.overEdge');
      await watchWordAndStamp(page, word);
      await chasmDrop(page);
      await expect(page.getByTestId('bonus-earned')).toBeVisible({ timeout: 10_000 });
      await snap(page, `01-rm-stamp-after-word-${lang}-390x844`);
      const seen = await page.evaluate(
        () => (window as unknown as { __fx30: { word: Box | null; stamp: Box | null }[] }).__fx30,
      );
      const meet = (a: Box, b: Box) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      expect(seen.some((f) => f.word)).toBe(true);
      expect(seen.some((f) => f.stamp)).toBe(true);
      const both = seen.filter((f) => f.word && f.stamp && meet(f.word, f.stamp));
      expect(both).toEqual([]);
    });
  });

  test.describe(`Larger text, ${lang}, 390x844`, () => {
    test('the calm line, the chasm bark and the earned pill are whole', async ({ page }) => {
      test.setTimeout(120_000);
      if (lang === 'es') setActiveLocale('es');
      await prefs(page, { text: 'larger' });
      await sluice(page, lang);
      // The calm turn's line: not clamped (the bonus goal goes before it is cut).
      const clamped = () =>
        page.evaluate(() => {
          const l = document.querySelector<HTMLElement>('.sw-read__line');
          return !!l && l.scrollHeight > l.clientHeight + 1;
        });
      expect(await clamped()).toBe(false);
      await snap(page, `02-larger-calm-line-${lang}-390x844`);
      await chasmDrop(page);
      // The bark: every word shows.
      const bark = page.locator('.sw-bark[data-on] .sw-bark__line');
      await expect(bark).toBeVisible({ timeout: 10_000 });
      const cut = await bark.evaluate(
        (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      );
      expect(cut).toBe(false);
      await snap(page, `03-larger-bark-${lang}-390x844`);
      await idle(page);
      // The earned pill: whole, above the prompt bar.
      const pill = page.getByTestId('bonus-chip');
      await expect(pill).toHaveAttribute('data-state', 'done');
      const r = await page.evaluate(() => {
        const rect = (s: string) => {
          const e = document.querySelector<HTMLElement>(s);
          if (!e) return null;
          const b = e.getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, h: b.height };
        };
        const p = document.querySelector<HTMLElement>('[data-testid="bonus-chip"]')!;
        const cs = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        // The painted pill is the padding box (its tap border is transparent).
        const paintTop = b.top + Number.parseFloat(cs.borderTopWidth);
        const paintBottom = b.bottom - Number.parseFloat(cs.borderBottomWidth);
        return {
          paintTop,
          paintBottom,
          read: rect('.sw-read'),
          banner: rect('.sw-banner[data-on]'),
          bark: rect('.sw-bark[data-on]'),
          top: rect('.tc-region[data-region="top"]'),
        };
      });
      // The top bar holds it (its region clips what spills), and nothing below covers it.
      const under = Math.min(
        r.top?.bottom ?? 9999,
        r.read?.top ?? 9999,
        r.banner?.top ?? 9999,
        r.bark?.top ?? 9999,
      );
      expect(r.paintBottom).toBeLessThanOrEqual(under + 0.5);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await snap(page, `04-larger-pill-earned-${lang}-390x844`);
    });
  });
}

test.describe('es, end-turn confirm', () => {
  test('"¿Terminar turno?" fits its button', async ({ page }) => {
    test.setTimeout(120_000);
    setActiveLocale('es');
    await prefs(page, {});
    await sluice(page, 'es');
    if ((await help(page).textContent()) === copy('cues.boardNote'))
      await page.locator('.sw-read[data-help]').click();
    // Calm turn done, the Drowned up: the first real turn, every hero still free.
    const end = page.locator('button.sw-end__btn');
    for (let i = 0; i < 4; i++) {
      const phase = await page.evaluate(
        () => (window as unknown as Win).__sw.battle!.state().battle?.calm,
      );
      if (!phase) break;
      await end.tap();
      if (await end.textContent().then((t) => t?.includes(copy('hud.end.ask')))) await end.tap();
      await idle(page);
    }
    await end.tap();
    await expect(end).toContainText(copy('hud.end.ask'));
    const o = await page.evaluate(() => (window as unknown as Win).__swOverflows());
    expect(o).toEqual([]);
    const fits = await end.evaluate((el) => {
      const w = el.firstElementChild as HTMLElement;
      const b = el.getBoundingClientRect();
      const r = w.getBoundingClientRect();
      return (
        r.left >= b.left - 0.5 && r.right <= b.right + 0.5 && el.scrollWidth <= el.clientWidth + 1
      );
    });
    expect(fits).toBe(true);
    await snap(page, '05-es-end-confirm-390x844');
  });
});

// panel23f-a: the TEMPEST tag was clipped under the "★Shatter" pill on battle 3 (The Cut).
// (360x640 at Larger text is left out: there the weather card's "Next: Frost" spills on its own,
// with or without the tag, whichever level is on.)
for (const [width, height, text] of [
  [390, 844, 'normal'],
  [390, 844, 'larger'],
  [360, 640, 'normal'],
] as const) {
  test.describe(`Tempest tag, ${width}x${height} ${text}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('the tag shows whole, clear of the bonus pill', async ({ page }) => {
      test.setTimeout(120_000);
      await prefs(page, { text });
      await sluice(page, 'en', 'the-cut');
      await page.evaluate(() => {
        const w = (window as unknown as Win).__sw.battle!;
        (w.state().battle as { difficulty?: string }).difficulty = 'tempest';
        const m = w.legal().find((a) => a.type === 'move');
        if (m) w.dispatch(m);
      });
      await idle(page);
      const tag = page.getByTestId('level-tag');
      await expect(tag).toBeVisible();
      await expect(page.getByTestId('bonus-chip')).toBeVisible();
      await snap(page, `06-tempest-tag-${width}x${height}-${text}`);
      const r = await page.evaluate(() => {
        const box = (s: string) => document.querySelector<HTMLElement>(s)!.getBoundingClientRect();
        const tagEl = document.querySelector<HTMLElement>('[data-testid="level-tag"]')!;
        const p = document.querySelector<HTMLElement>('[data-testid="bonus-chip"]')!;
        const cs = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        const t = tagEl.getBoundingClientRect();
        const top = box('.tc-region[data-region="top"]');
        return {
          tag: { top: t.top, bottom: t.bottom, w: tagEl.scrollWidth, cw: tagEl.clientWidth },
          pillTop: b.top + Number.parseFloat(cs.borderTopWidth),
          pillBottom: b.bottom - Number.parseFloat(cs.borderBottomWidth),
          region: { top: top.top, bottom: top.bottom },
        };
      });
      // Not under the pill's painted face, inside the top bar, and not cut at the side.
      expect(r.tag.bottom <= r.pillTop + 0.5 || r.tag.top >= r.pillBottom - 0.5).toBe(true);
      expect(r.tag.top).toBeGreaterThanOrEqual(r.region.top - 0.5);
      expect(r.pillBottom).toBeLessThanOrEqual(r.region.bottom + 0.5);
      expect(r.tag.w).toBeLessThanOrEqual(r.tag.cw + 1);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    });
  });
}

test.describe('landscape reward', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('(g) the Try Tempest nudge sits centred in the reward card', async ({ page }) => {
    test.setTimeout(180_000);
    await prefs(page, {});
    await boot(page, DEV_URL);
    await page.getByRole('button', { name: copy('title.start') }).click();
    await page.getByTestId('run-region-reedwater').click();
    await page.getByTestId('run-set-out').click();
    await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
    // Deploy, then clear the shore with the bonus met and one move: a three-star win.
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
    await page.evaluate(() => {
      const b = (window as unknown as Win).__sw.battle!;
      const s = b.state().battle!;
      s.units = s.units.filter((u) => u.side !== 'drowned');
      s.spawns = [];
      s.spawnSchedule = s.spawnSchedule.map(() => 0);
      delete (s as { spawnCycle?: unknown }).spawnCycle;
      if (s.bonus) {
        const { failed: _f, ...bonus } = s.bonus;
        s.bonus = { ...bonus, done: true };
      }
      const move = b.legal().find((a) => a.type === 'move');
      if (move) b.dispatch(move);
    });
    const nudge = page.getByTestId('run-try-tempest');
    const go = page.locator('.sw-panel .sw-panel__row button').first();
    await expect
      .poll(
        async () => {
          await page.evaluate(() => {
            const b = (window as unknown as Win).__sw.battle;
            if (b?.busy()) b.skip();
          });
          if (await nudge.isVisible()) return true;
          if (await go.isVisible()) await go.click().catch(() => {});
          return false;
        },
        { timeout: 60_000, intervals: [250] },
      )
      .toBe(true);
    await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        if (Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
      }
    });
    await frames(page);
    await snap(page, '07-landscape-reward-nudge');
    const r = await nudge.evaluate((n) => {
      const card = n.closest<HTMLElement>('.sw-run__win') ?? n.parentElement!;
      const a = n.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return { mid: a.left + a.width / 2, cmid: c.left + c.width / 2, w: a.width, cw: c.width };
    });
    expect(r.w).toBeLessThan(r.cw);
    expect(Math.abs(r.mid - r.cmid)).toBeLessThan(6);
  });
});
