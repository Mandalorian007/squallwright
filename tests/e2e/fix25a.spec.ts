/**
 * fix25a (panel23c): the bonus goal in play. A real run's first battle in phone portrait and
 * phone landscape: the labelled pill shows (12 px+, on screen, clear of the help line), meeting the
 * goal stamps "Bonus ★ earned", and the reward names the bonus on its line (landscape too).
 *
 * Screenshots go to FIX25A_SHOTS when set (FIX25A_TAG names them), else nowhere.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, pastCalm, screen } from './helpers';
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
  };
}

const tid = (page: Page, id: string) => page.getByTestId(id);
const SHOTS = process.env.FIX25A_SHOTS;
const TAG = process.env.FIX25A_TAG ?? 'after';

async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${TAG}-${name}.png` });
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, isMobile: true, hasTouch: true });

    test('the bonus pill reads, stamps when met, and the reward names it', async ({ page }) => {
      test.setTimeout(180_000);
      await boot(page, DEV_URL);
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
      });
      await boot(page, DEV_URL);
      await page.getByRole('button', { name: copy('title.start') }).click();
      await expect(screen(page, 'run')).toBeAttached();
      await tid(page, 'run-region-reedwater').click();
      await tid(page, 'run-set-out').click();
      await expect(screen(page, 'battle')).toBeAttached();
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
      const chip = tid(page, 'bonus-chip');
      await expect(chip).toBeVisible();
      const fit = await chip.evaluate((c) => {
        const r = c.getBoundingClientRect();
        const label = c.querySelector('.sw-turn__bonuslabel') as HTMLElement;
        const read = document.querySelector('.sw-read') as HTMLElement | null;
        const rr = read?.getBoundingClientRect();
        const over =
          !!rr &&
          rr.width > 0 &&
          r.left < rr.right &&
          r.right > rr.left &&
          r.top < rr.bottom &&
          r.bottom > rr.top;
        return {
          onScreen: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          labelShown: getComputedStyle(label).display !== 'none' && label.textContent !== '',
          px: parseFloat(getComputedStyle(label).fontSize) >= 12,
          clipped: label.scrollWidth > label.clientWidth + 1,
          overRead: over,
        };
      });
      expect(fit).toEqual({
        onScreen: true,
        labelShown: true,
        px: true,
        clipped: false,
        overRead: false,
      });
      await snap(page, `pill-${vp.width}x${vp.height}`);

      // Meet the goal and clear the shore; one legal move ends the battle as won.
      await page.evaluate(() => {
        const b = (window as unknown as Win).__sw.battle!;
        const s = b.state().battle!;
        s.units = s.units.filter((u) => u.side !== 'drowned');
        s.spawns = [];
        s.spawnSchedule = s.spawnSchedule.map(() => 0);
        delete (s as { spawnCycle?: unknown }).spawnCycle;
        if (s.bonus) s.bonus = { ...s.bonus, done: true };
        const move = b.legal().find((a) => a.type === 'move');
        if (move) b.dispatch(move);
      });
      await expect(chip).toHaveAttribute('data-state', 'done');
      await expect(tid(page, 'bonus-earned')).toBeVisible();
      await expect(tid(page, 'bonus-earned')).toHaveText(copy('battle.bonus.earned'));
      if (SHOTS) await page.waitForTimeout(350);
      await snap(page, `stamp-${vp.width}x${vp.height}`);
      await page.waitForFunction(
        () => {
          const b = (window as unknown as Win).__sw.battle;
          if (b?.busy()) b.skip();
          return b?.state().battle?.phase === 'won';
        },
        undefined,
        { timeout: 30_000, polling: 100 },
      );
      const go = page.locator('.sw-panel').getByRole('button', {
        name: anyOf(
          copyPattern('words.go.continue', {}, { anchor: true }),
          copyPattern('words.go.seeRun', {}, { anchor: true }),
        ),
      });
      await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
      if (await go.isVisible()) await go.click();
      await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
      const bonus = tid(page, 'run-bonus');
      await expect(bonus).toBeVisible();
      await expect(bonus).toHaveAttribute('data-met', '');
      await snap(page, `reward-${vp.width}x${vp.height}`);
    });
  });
}

// fix25a (panel23c #2): the longest pill (Spanish "Rayo por agua 0/1" on the mill-dam) at Larger
// text keeps itself and the weather band whole, in each phone size.
for (const [width, height] of [
  [390, 844],
  [375, 667],
  [844, 390],
] as const) {
  for (const lang of ['en', 'es'] as const) {
    test.describe(`fix25a pill fit ${lang} ${width}x${height}`, () => {
      test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });
      test('the longest pill and the weather band fit at Larger text', async ({ page }) => {
        test.setTimeout(120_000);
        await page.addInitScript(() => {
          localStorage.setItem(
            'thunderclap:squallwright:settings',
            JSON.stringify({ v: 1, t: 1, d: { motion: 'auto', text: 'larger', haptics: true } }),
          );
        });
        await boot(page, `${DEV_URL}?scene=maps&map=mill-dam&hand=1&lang=${lang}`);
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
        await expect(tid(page, 'bonus-chip')).toBeVisible();
        const o = await page.evaluate(() => {
          const clip = (el: HTMLElement | null) =>
            !!el && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
          const label = document.querySelector<HTMLElement>('.sw-turn__bonuslabel');
          const chip = document.querySelector<HTMLElement>('[data-testid="bonus-chip"]')!;
          const r = chip.getBoundingClientRect();
          return {
            label: clip(label),
            onScreen: r.left >= 0 && r.right <= innerWidth && r.top >= 0,
            px: parseFloat(getComputedStyle(label!).fontSize) >= 12,
            hud: (window as unknown as { __swOverflows?: () => unknown[] }).__swOverflows?.() ?? [],
          };
        });
        expect(o).toEqual({ label: false, onScreen: true, px: true, hud: [] });
        await snap(page, `fit-${lang}-${width}x${height}`);
      });
    });
  }
}
