/**
 * fix26a (panel23d #2, #3): the bonus pill opens its card on a phone, portrait and landscape, in
 * English and Spanish: the whole goal, its progress, and (a chasm goal) where the drops are. It
 * opens by tap and by keyboard (Enter), closes on Escape, and stays on screen.
 *
 * Screenshots go to FIX26A_SHOTS when set (FIX26A_TAG names them), else nowhere.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, pastCalm } from './helpers';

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

const tid = (page: Page, id: string) => page.getByTestId(id);
const SHOTS = process.env.FIX26A_SHOTS;
const TAG = process.env.FIX26A_TAG ?? 'after';

async function snap(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${TAG}-${name}.png` });
}

const GOAL = { en: 'Push a Drowned into a chasm', es: 'Empuja a un Ahogado a un abismo' };

for (const [width, height] of [
  [390, 844],
  [844, 390],
] as const) {
  for (const lang of ['en', 'es'] as const) {
    test.describe(`fix26a bonus card ${lang} ${width}x${height}`, () => {
      test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });
      test('the pill opens a card with the whole goal; Escape and Enter work', async ({ page }) => {
        test.setTimeout(120_000);
        await boot(page, `${DEV_URL}?scene=maps&map=sluice&hand=1&lang=${lang}`);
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
        const pill = tid(page, 'bonus-chip');
        await expect(pill).toBeVisible();
        await snap(page, `board-${lang}-${width}x${height}`);
        await pill.tap();
        const card = tid(page, 'bonus-card');
        await expect(card).toBeVisible();
        await expect(pill).toHaveAttribute('aria-expanded', 'true');
        await expect(tid(page, 'bonus-card-goal')).toHaveText(GOAL[lang]);
        await expect(tid(page, 'bonus-card-where')).toBeVisible();
        const fit = await card.evaluate((c) => {
          const r = c.getBoundingClientRect();
          return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
        });
        expect(fit).toBe(true);
        await snap(page, `card-${lang}-${width}x${height}`);
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
        await expect(pill).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(card).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
      });
    });
  }
}
