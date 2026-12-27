/**
 * A boss battle's turn box (osric9, critic P3; refine3 #10): "Turn 14 · Boss" on one line stays
 * inside its HUD box at the phone viewports and on desktop. Runs in the dev scene `?scene=hud`,
 * with the battle's turn limit set to 0 and its kind 'boss' (as a boss battle's are).
 */
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, shot } from './helpers';

type Win = {
  __swHud: {
    state(): { battle: { turn: number; turnLimit: number; kind: string } };
    select(id: string | null): void;
  };
  __swOverflows(): unknown[];
};

const VIEWPORTS = [
  [844, 390],
  [667, 375],
  [390, 844],
  [360, 780],
  [1280, 720],
] as const;

type R = { l: number; t: number; r: number; b: number };

for (const [width, height] of VIEWPORTS) {
  const touch = width < 1000;
  test.describe(`boss turn box at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });

    test('"Turn 14 · Boss" fits inside the turn box', async ({ page }) => {
      await boot(page, `${DEV_URL}?scene=hud`);
      // The scene's opening turn banner can still be playing and set the turn back to 1: retry
      // until the boss turn holds.
      await expect(async () => {
        await page.evaluate(() => {
          const w = window as unknown as Win;
          const b = w.__swHud.state().battle;
          b.turnLimit = 0;
          b.turn = 14;
          b.kind = 'boss';
          w.__swHud.select(null);
        });
        await frames(page);
        expect(await page.locator('.sw-turn__num').textContent()).toBe(
          `14 · ${copy('words.bossTurn')}`,
        );
      }).toPass({ timeout: 10_000 });
      const rects = await page.evaluate(() => {
        const box = (s: string) => {
          const el = document.querySelector<HTMLElement>(s);
          if (!el || el.closest('[hidden]')) return null;
          const r = el.getBoundingClientRect();
          return { l: r.left, t: r.top, r: r.right, b: r.bottom };
        };
        return {
          box: box('.sw-turn'),
          text: box('.sw-turn__text'),
          num: box('.sw-turn__num'),
          btns: box('.sw-turn__btns'),
        };
      });
      const what = JSON.stringify(rects);
      expect(rects.num, what).not.toBeNull();
      const inside = (a: R | null, o: R | null) =>
        !!a && !!o && a.l >= o.l - 0.5 && a.t >= o.t - 0.5 && a.r <= o.r + 0.5 && a.b <= o.b + 0.5;
      expect(inside(rects.num, rects.box), what).toBe(true);
      // The words never run under the mute and pause buttons.
      const clear = (a: R | null, o: R | null) =>
        !a || !o || a.r <= o.l + 0.5 || o.r <= a.l + 0.5 || a.b <= o.t + 0.5 || o.b <= a.t + 0.5;
      expect(clear(rects.num, rects.btns), what).toBe(true);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await shot(page, `boss-turn/${width}x${height}`);
    });
  });
}
