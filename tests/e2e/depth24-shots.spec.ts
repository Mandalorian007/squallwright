/**
 * depth24: the bonus goal chip in the battle HUD, on the calm turn and after, in portrait and on a
 * desktop window. Screenshots only (to DEPTH24_SHOTS, else docs/design/screens/local/depth24/).
 */
import { join } from 'node:path';
import { test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, pastCalm, SCREENS_DIR } from './helpers';

const OUT = process.env.DEPTH24_SHOTS ?? join(SCREENS_DIR, 'depth24');
const TAG = process.env.DEPTH24_TAG ?? 'after';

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
  { width: 1280, height: 800, isMobile: false },
]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
    });
    test('bonus chip on the calm turn and after', async ({ page }) => {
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
