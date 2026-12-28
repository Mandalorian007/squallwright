/**
 * No button's words spill out of its box (screens2 lane, from a player's report: the title's
 * Continue had a second line that did not fit and was cut off).
 *
 * Every button on the title (fresh, with a saved run, and asking "Start over?"), on the run's
 * between-battle screens and on the battle's result panels is measured at the phone sizes:
 * its content must fit (scrollWidth/scrollHeight within the client box), every child must sit
 * inside it, and it must be on screen. Dev server (`?scene=`, `window.__sw`).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/buttons/.
 */
import type { Page } from '@playwright/test';
import type { GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, screen, shot } from './helpers';

interface Win {
  __sw: { keep(state: GameState): void; toTitle(): Promise<void> };
  __swRun: { jump(name: string): void; state(): GameState };
  __swHud: { fire(name: string): void };
}

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390, phone: true },
  { name: '667x375', width: 667, height: 375, phone: true },
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: '360x780', width: 360, height: 780, phone: true },
  // Larger screens too: there the title's buttons stay narrow while their type grows.
  { name: '1024x768', width: 1024, height: 768, phone: false },
  { name: '1280x720', width: 1280, height: 720, phone: false },
] as const;

const RUN_SCREENS = [
  'chooseRegion',
  'reward',
  'bossReward',
  'page',
  'upgrade',
  'secondRegion',
  'bay',
  'won',
  'lost',
] as const;

/** Each visible button whose words do not fit, as "label: what is wrong" (expected: none). */
function spills(page: Page, minTap = 0): Promise<string[]> {
  return page.evaluate((min) => {
    const out: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>('button, [role="button"]')) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(b);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const name = `"${(b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 48)}"`;
      if (b.scrollWidth > b.clientWidth + 1) {
        out.push(`${name}: ${b.scrollWidth}px of words in ${b.clientWidth}px of width`);
      }
      if (b.scrollHeight > b.clientHeight + 1) {
        out.push(`${name}: ${b.scrollHeight}px of words in ${b.clientHeight}px of height`);
      }
      for (const c of b.querySelectorAll<HTMLElement>('*')) {
        const q = c.getBoundingClientRect();
        if (q.width === 0 || q.height === 0) continue;
        if (
          q.left < r.left - 1 ||
          q.right > r.right + 1 ||
          q.top < r.top - 1 ||
          q.bottom > r.bottom + 1
        ) {
          out.push(`${name}: "${(c.textContent ?? '').trim().slice(0, 32)}" leaves the button`);
        }
      }
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
        out.push(`${name}: off screen`);
      }
      if (min > 0 && (r.width < min - 0.5 || r.height < min - 0.5)) {
        out.push(`${name}: ${Math.round(r.width)}×${Math.round(r.height)}, under ${min}px`);
      }
    }
    return out;
  }, minTap);
}

/**
 * gatefix31: keep `save` and open the title on it. Under the full gate the page once reloaded
 * under this call (the snapshot showed the boot screen; "Execution context was destroyed").
 * gap33c ruled out a lost GPU device (that logs `[gpu] device lost` as a console error, which
 * the guards would have reported beside it, and they did not) and a re-optimised dependency
 * (the deps cache was unchanged), leaving the dev server's own reload when a file in the
 * checkout changed mid-run (by elimination: its "page reload" lines were not in the log then). The e2e dev server now watches no files (vite.config.ts),
 * and a real device loss is named in the run's output (fixtures.ts). A reload loses nothing this
 * step needs, so the retry stays for the device case: wait for the game to boot again, once.
 */
async function keepThenTitle(page: Page, save: GameState): Promise<void> {
  const run = () =>
    page.evaluate(async (s) => {
      const w = window as unknown as Win;
      w.__sw.keep(s);
      await w.__sw.toTitle();
    }, save);
  try {
    await run();
  } catch (err) {
    if (!/context was destroyed|navigat/i.test((err as Error).message)) throw err;
    await page.waitForLoadState('load');
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
    await run();
  }
}

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
}

for (const vp of VIEWPORTS) {
  test.describe(`button words fit at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.phone ? 2 : 1,
      isMobile: vp.phone,
      hasTouch: vp.phone,
    });

    test('the run screens, and the title with each saved place', async ({ page }) => {
      // The between-battle screens (the reward's choices among them), and a save from each.
      await boot(page, `${DEV_URL}?scene=run&seed=1`);
      await page.waitForFunction(() => (window as unknown as Win).__swRun != null);
      const saves: GameState[] = [];
      for (const name of RUN_SCREENS) {
        await page.evaluate((n) => (window as unknown as Win).__swRun.jump(n), name);
        await settled(page);
        expect(await spills(page, 44), `run screen: ${name}`).toEqual([]);
        if (name === 'upgrade') {
          await page.locator('[data-kind="upgrade"][data-testid^="run-pick-"]').first().click();
          await settled(page);
          expect(await spills(page, 44), 'run screen: upgrade, one picked').toEqual([]);
        }
        if (name !== 'won' && name !== 'lost' && name !== 'page') {
          saves.push(await page.evaluate(() => (window as unknown as Win).__swRun.state()));
        }
      }

      // The longest place a run can be saved at: a long region name, at its boss.
      const far = structuredClone(saves[1] ?? saves[0]) as GameState;
      if (far.run) {
        far.run.region = 'gale-cliffs';
        far.run.battleIndex = 2;
        far.run.stage = 'battle';
        saves.push(far);
      }

      // The title, fresh: Start and the Daily Squall.
      await boot(page, DEV_URL);
      await page.evaluate(() => localStorage.clear());
      await boot(page, DEV_URL);
      await expect(page.getByTestId('start')).toBeVisible();
      await settled(page);
      expect(await spills(page, 44), 'title, no save').toEqual([]);

      // The title with a run saved at each place: Continue names it, in full.
      const seen = new Set<string>();
      for (const save of saves) {
        await keepThenTitle(page, save);
        const cont = page.getByTestId('continue');
        await expect(cont).toBeVisible();
        await settled(page);
        const words = (await cont.textContent()) ?? '';
        expect(await spills(page, 44), `title: ${words}`).toEqual([]);
        if (!seen.has(words)) {
          seen.add(words);
          if (seen.size <= 2) await shot(page, `buttons/title-${vp.name}-${seen.size}`);
        }
      }
      expect(seen.size).toBeGreaterThan(2);

      // New run over a saved run asks first: both answers fit too.
      await page.getByTestId('start').click();
      await expect(page.getByTestId('new-run-ask')).toBeVisible();
      await settled(page);
      expect(await spills(page, 44), 'title: start over?').toEqual([]);
      await page.getByTestId('new-run-keep').click();
      await page.evaluate(() => localStorage.clear());
    });

    for (const end of ['won', 'lost'] as const) {
      test(`the battle's result panel (${end})`, async ({ page }) => {
        await boot(page, `${DEV_URL}?scene=hud`);
        await expect(screen(page, 'dev:hud')).toBeAttached();
        await page.waitForFunction(() => (window as unknown as Win).__swHud != null);
        await page.evaluate((e) => (window as unknown as Win).__swHud.fire(e), end);
        const panel = page.locator('.sw-panel');
        await expect(panel.getByRole('button').first()).toBeVisible({ timeout: 20_000 });
        await animationsDone(page); // the panel's rise
        await settled(page);
        expect(await spills(page), `result: ${end}`).toEqual([]);
        await shot(page, `buttons/result-${vp.name}-${end}`);
      });
    }
  });
}
