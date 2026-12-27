/**
 * fix25a (panel23c): the bonus pill in the battle HUD on the calm turn and after, in phone
 * portrait and phone landscape. Screenshots only (to FIX25A_SHOTS, else
 * docs/design/screens/local/fix25a/); FIX25A_TAG names them before/after.
 */
import { join } from 'node:path';
import { test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, pastCalm, SCREENS_DIR } from './helpers';

const OUT = process.env.FIX25A_SHOTS ?? join(SCREENS_DIR, 'fix25a');
const TAG = process.env.FIX25A_TAG ?? 'after';

interface Win {
  __sw: {
    battle: {
      busy(): boolean;
      skip(): void;
      legal(): { type: string }[];
      dispatch(a: unknown): void;
      state(): { battle: { phase: string } | null };
    } | null;
  };
}

for (const vp of [
  { width: 390, height: 844, isMobile: true },
  { width: 844, height: 390, isMobile: true },
]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
    });
    test('bonus pill on the calm turn and after', async ({ page }) => {
      test.setTimeout(120_000);
      await boot(page, `${DEV_URL}?scene=maps&map=the-spit&hand=1`);
      await page.waitForFunction(
        () => {
          const b = (window as unknown as Partial<Win>).__sw?.battle;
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
      await animationsDone(page);
      await frames(page);
      await page.screenshot({ path: join(OUT, `${TAG}-calm-${vp.width}x${vp.height}.png`) });
      await pastCalm(page);
      await animationsDone(page);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(OUT, `${TAG}-turn2-${vp.width}x${vp.height}.png`) });
    });
  });
}
