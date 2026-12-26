/**
 * The board render layer in its dev fixture (docs/archive/workstreams/board2.md): every tile on screen
 * at the four D-012 viewports, a readable tile in portrait, the phone GPU budget (scene at 1.5
 * device px per CSS px), and the deploy marks, tutorial cue and boss phase drawn without an
 * error. Screenshots (git-ignored) go to docs/design/screens/local/board2/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface BoardProbe {
  ready: boolean;
  busy(): boolean;
  play(name: string): void;
  deploy(): void;
  cue(on: boolean): void;
  scale(): number;
  tileClient(x: number, y: number): { x: number; y: number };
  layer: { tileSizePx(): { w: number; h: number } };
  state(): { battle: { w: number; h: number } };
}
type Win = { __board?: BoardProbe };

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390, phone: true },
  { name: '667x375', width: 667, height: 375, phone: true },
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: '1280x720', width: 1280, height: 720, phone: false },
];

async function openBoard(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=board&clean&fixture`);
  await page.waitForFunction(() => (window as unknown as Win).__board?.ready === true);
  await frames(page);
}

function board<T>(page: Page, fn: (b: BoardProbe) => T): Promise<T> {
  return page.evaluate((src) => {
    const b = (window as unknown as Win).__board;
    if (!b) throw new Error('no board');
    return new Function('b', `return (${src})(b)`)(b) as T;
  }, fn.toString());
}

for (const vp of VIEWPORTS) {
  test.describe(`board at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.phone,
      isMobile: vp.phone,
      deviceScaleFactor: vp.phone ? 2 : 1,
    });

    test('fits, reads and stays in budget', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openBoard(page);

      // Every tile centre is on screen.
      const off = await board(page, (b) => {
        const out: string[] = [];
        const s = b.state().battle;
        for (let y = 0; y < s.h; y++)
          for (let x = 0; x < s.w; x++) {
            const p = b.tileClient(x, y);
            if (p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight) out.push(`${x},${y}`);
          }
        return out;
      });
      expect(off).toEqual([]);

      // A tile big enough to read and tap (portrait was 21 px tall before board2).
      const tile = await board(page, (b) => b.layer.tileSizePx());
      expect(tile.w).toBeGreaterThanOrEqual(40);
      expect(tile.h).toBeGreaterThanOrEqual(vp.width < vp.height ? 28 : 20);

      // Phones render the scene at 1.5 device px per CSS px; desktop at full resolution.
      const scale = await board(page, (b) => b.scale());
      expect(scale).toBeCloseTo(vp.phone ? 0.75 : 1, 1);

      await board(page, (b) => b.deploy());
      await frames(page);
      await shot(page, `board2/e2e-${vp.name}-deploy`);
      await board(page, (b) => b.cue(true));
      await frames(page);
      await shot(page, `board2/e2e-${vp.name}-cue`);
      await board(page, (b) => b.cue(false));

      // The Maelstrom's second phase swaps in the engine model (render side only: the fixture
      // plays the event, its state keeps the def).
      await board(page, (b) => b.play('bossPhase'));
      await page.waitForTimeout(600);
      await page.waitForFunction(() => !(window as unknown as Win).__board?.busy());
      await shot(page, `board2/e2e-${vp.name}-engine`);
      expect(errors).toEqual([]);
    });
  });
}
