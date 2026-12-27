/**
 * flow23 (panel23 #8): battle 3 (Reedbeds) at 390x844 cropped its side tips, and with them spawn
 * marks and move tiles. At the start of a battle every tile is on screen, at phone portrait (two
 * sizes) and phone landscape. The frame depends only on the board's size (every map is 8x8,
 * src/content/starts-visible.test.ts), so one map stands for them all; the starts' own check
 * (no hero hidden behind another or a hill) is that unit test.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, cameraStill, DEV_URL, frames, shot } from './helpers';

type Win = {
  __sw: {
    battle: {
      busy(): boolean;
      skip(): void;
      screenOf(x: number, y: number): { x: number; y: number };
      state(): { battle: { phase: string } | null };
      legal(): { type: string; x?: number; y?: number }[];
      dispatch(a: unknown): void;
    } | null;
  };
};

/** Reedbeds, hand-played, deployed and waiting for the player's first move. */
async function ready(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=maps&map=reedbeds&hand=1`);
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
    { timeout: 60_000 },
  );
  await frames(page);
  await cameraStill(page);
}

/** The board's four outer corners on screen (the tiles' grid is affine at rest). */
const corners = (page: Page) =>
  page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const o = b.screenOf(0, 0);
    const ex = b.screenOf(7, 0);
    const ey = b.screenOf(0, 7);
    const ux = { x: (ex.x - o.x) / 7, y: (ex.y - o.y) / 7 };
    const uy = { x: (ey.x - o.x) / 7, y: (ey.y - o.y) / 7 };
    const at = (gx: number, gy: number) => ({
      x: o.x + gx * ux.x + gy * uy.x,
      y: o.y + gx * ux.y + gy * uy.y,
    });
    return [at(-0.5, -0.5), at(7.5, -0.5), at(-0.5, 7.5), at(7.5, 7.5)];
  });

for (const vp of [
  { name: '390x844', width: 390, height: 844 },
  { name: '375x667', width: 375, height: 667 },
  { name: '844x390', width: 844, height: 390 },
] as const) {
  test.describe(`flow23 fit @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: true, hasTouch: true });

    test('every tile of battle 3 is on screen at the start', async ({ page }) => {
      await ready(page);
      const bad = (await corners(page)).filter(
        (p) => p.x < -1 || p.x > vp.width + 1 || p.y < -1 || p.y > vp.height + 1,
      );
      expect(bad).toEqual([]);
      // Every legal move tile's centre is on screen too (it lies inside the board, but say so).
      const off = await page.evaluate(
        ([w, h]) => {
          const b = (window as unknown as Win).__sw.battle!;
          return b
            .legal()
            .filter((a) => a.type === 'move')
            .map((a) => b.screenOf(a.x!, a.y!))
            .filter((p) => p.x < 0 || p.x > w! || p.y < 0 || p.y > h!);
        },
        [vp.width, vp.height],
      );
      expect(off).toEqual([]);
      await shot(page, `flow23/fit-${vp.name}`);
    });
  });
}
