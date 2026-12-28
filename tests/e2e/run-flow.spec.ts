/**
 * The run between battles (`?scene=run`, dev server): a whole run walked by taps on the real
 * rules, with the battles won or lost by the gallery's stand-in buttons. Region map, set out,
 * reward, the boss page, spending a core, the next region, the Bay, the run won; and a run lost.
 * Every tap target is at least 44 px, and the fixture fails any overflow or console error.
 *
 * Screenshots (git-ignored) of every screen at the reference viewports (360x780 too) go to
 * docs/design/screens/local/run-flow/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, frames, regionName, screen, shot } from './helpers';

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390, phone: true },
  { name: '667x375', width: 667, height: 375, phone: true },
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: '360x780', width: 360, height: 780, phone: true },
  { name: '1280x720', width: 1280, height: 720, phone: false },
] as const;

const JUMPS = [
  'chooseRegion',
  'battle',
  'reward',
  'bossReward',
  'page',
  'upgrade',
  'secondRegion',
  'bay',
  'won',
  'lost',
] as const;

const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]`);

const runScreen = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="run"]')?.dataset.screen);

const stage = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as { __swRun: { state(): { run: { stage: string } | null } } }
      ).__swRun.state().run?.stage,
  );

/** Every visible button on the page is at least 44 by 44 CSS px. */
async function tapTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const small: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>('#app button, [data-testid] button')) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (getComputedStyle(b).visibility === 'hidden') continue;
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5)
        small.push(
          `${b.dataset.testid ?? b.textContent} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`,
        );
    }
    return small;
  });
}

async function open(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=run&seed=1`);
  await expect(screen(page, 'dev:run')).toBeAttached();
  await expect(tid(page, 'run')).toBeVisible();
}

test.describe('run flow', () => {
  test('a whole run, played by taps', async ({ page }) => {
    await open(page);
    expect(await runScreen(page)).toBe('chooseRegion');
    await expect(tid(page, 'run-strip')).toContainText(
      copy('flow.regionsHeld', { done: 0, total: 4 }),
    );

    // The first open region is chosen already; tapping another shows its deck.
    await tid(page, 'run-region-gale-cliffs').click();
    await expect(tid(page, 'run-region-detail')).toContainText(regionName('gale-cliffs'));
    await tid(page, 'run-region-reedwater').click();
    await expect(tid(page, 'run-region-detail')).toContainText(regionName('reedwater'));
    await tid(page, 'run-set-out').click();
    expect(await stage(page)).toBe('battle');
    await expect(tid(page, 'dev-battle')).toBeVisible();

    // Battle 1: two houses hit; the win repairs the town 2 (D-032), back to full. The heroes'
    // own health is a separate, named line (hearts18).
    await tid(page, 'dev-win-hit').click();
    await expect(tid(page, 'run-reward')).toBeVisible();
    await expect(tid(page, 'run-strip')).toContainText(
      copy('runView.battleLabel', { n: 1, of: 4 }),
    );
    await expect(tid(page, 'run-mended')).toContainText(`${copy('words.town')} +2 · full`); // literal: ' · full' built in run/flow.ts;
    await expect(tid(page, 'run-mended-why')).not.toBeEmpty(); // fix23a: the heal says why
    await expect(tid(page, 'run-heroes')).toContainText(copy('words.heroes.allUnhurt'));
    // refine1 (critic #10): the gold button names the next screen.
    await expect(tid(page, 'run-continue')).toHaveText(copy('runView.go.battle', { n: 2 }));
    await tid(page, 'run-continue').click();
    // flow15: the Reedwater teaches over three battles before its boss.
    for (let i = 2; i <= 3; i++) {
      await tid(page, 'dev-win').click();
      await expect(tid(page, 'run-continue')).toHaveText(
        i === 3 ? copy('runView.go.boss') : copy('runView.go.battle', { n: i + 1 }),
      );
      await tid(page, 'run-continue').click();
    }

    // The boss: a page, then the core.
    await tid(page, 'dev-win').click();
    await expect(tid(page, 'run-reward')).toContainText(copy('runView.why.boss'));
    // critic3 #10: no lore detour mid-run; Continue is the only way on.
    await expect(tid(page, 'run-read-page')).toHaveCount(0);
    await tid(page, 'run-continue').click();
    expect(await stage(page)).toBe('upgrade');
    await expect(tid(page, 'run-upgrade')).toBeVisible();
    // screens5 (uxa11y #7): no greyed button before a pick; it appears once a card is picked.
    await expect(tid(page, 'run-take')).toHaveCount(0);
    // Three upgrade cards; the hearts card only when a heart is missing (uxa11y #29).
    const cards = page.locator('[data-kind="upgrade"][data-testid^="run-pick-"]');
    await expect(cards).toHaveCount(3);
    const taken = ((await cards.first().getAttribute('data-testid')) ?? '').slice(
      'run-pick-'.length,
    );
    await cards.first().click();
    await expect(tid(page, 'run-take')).toHaveText(
      copyPattern('flow.upgrade.take', {}, { anchor: true }),
    );
    await tid(page, 'run-take').click();

    // Back on the map: the Reedwater is held, two regions are left before the Bay.
    expect(await stage(page)).toBe('chooseRegion');
    await expect(tid(page, 'run-strip')).toContainText(
      copy('flow.regionsHeld', { done: 1, total: 4 }),
    );
    await expect(tid(page, 'run-region-reedwater')).toBeDisabled();
    // focus35: a tap on it says why it can't be picked, on the line over Set out.
    const held = await tid(page, 'run-region-reedwater').getAttribute('aria-label');
    await tid(page, 'run-region-reedwater').click({ force: true });
    await expect(page.locator('.sw-run__next[data-why]')).toHaveText(held ?? 'x');

    // Each region is one battle and its boss (D-032; flow15: the Reedwater's three make 9 fights).
    for (const region of ['gale-cliffs', 'rime-fens']) {
      await tid(page, `run-region-${region}`).click();
      await tid(page, 'run-set-out').click();
      for (let i = 0; i < 2; i++) {
        await tid(page, 'dev-win').click();
        if (i === 1) {
          // The boss's own pick is "+1 upgrade to pick" on its reward, never "saved" (polish 5).
          if (region === 'gale-cliffs') await expect(tid(page, 'run-saved-picks')).toHaveCount(0);
          else
            await expect(tid(page, 'run-saved-picks')).toHaveText(
              copy('flow.strip.saved', { n: 1 }),
            );
          await tid(page, 'run-continue').click();
          // The upgrade already owned is never offered again.
          await expect(tid(page, `run-pick-${taken}`)).toHaveCount(0);
          if (region === 'gale-cliffs') {
            await tid(page, 'run-skip').click();
            // critic5 #5: the saved pick shows on the map.
            await expect(tid(page, 'run-saved-picks')).toHaveText(
              copy('flow.strip.saved', { n: 1 }),
            );
          } else {
            // critic3 #10: only the Bay is left, so no "Save it for later": the foot says pick now.
            await expect(tid(page, 'run-skip')).toHaveCount(0);
            await expect(tid(page, 'run')).toContainText(copy('flow.upgrade.hintBayMany'));
            await expect(tid(page, 'run')).toContainText(
              copyPattern('flow.upgrade.toPick', { n: 2 }),
            );
            // Two cores (one kept from the Cliffs): both are spent here.
            for (let n = 0; n < 2; n++) {
              // critic5 #5: after the first pick the header says one more is left.
              if (n === 1)
                await expect(tid(page, 'run')).toContainText(copyPattern('flow.upgrade.oneMore'));
              await page
                .locator('[data-kind="upgrade"][data-testid^="run-pick-"]:enabled')
                .first()
                .click();
              await tid(page, 'run-take').click();
            }
          }
        } else {
          await tid(page, 'run-continue').click();
        }
      }
    }

    // The Bay comes last, alone.
    await expect(tid(page, 'run-strip')).toContainText(
      copy('flow.regionsHeld', { done: 3, total: 4 }),
    );
    await tid(page, 'run-region-drowned-bay').click();
    await tid(page, 'run-set-out').click();
    await tid(page, 'dev-win').click();
    expect(await stage(page)).toBe('won');
    await expect(tid(page, 'run-won')).toBeVisible();
    // critic3 #10: a beat first (the heroes cheer), then the stats; no core count at the end.
    await expect(tid(page, 'run-won-heroes')).toBeVisible();
    await expect(tid(page, 'run-strip')).not.toContainText(/\bcores?\b/); // literal: a retired word must never come back
    await expect(tid(page, 'run-totals').locator('[data-key="battlesWon"] dd')).toHaveText('9'); // literal: a number
    expect(await tapTargets(page)).toEqual([]);

    await tid(page, 'run-new').click();
    expect(await stage(page)).toBe('chooseRegion');
  });

  test('a run lost ends on the lost screen', async ({ page }) => {
    await open(page);
    await tid(page, 'run-set-out').click();
    await tid(page, 'dev-lose').click();
    expect(await stage(page)).toBe('lost');
    await expect(tid(page, 'run-lost')).toContainText(copy('run.lost.glassEmpty'));
    await expect(tid(page, 'run-totals')).toBeVisible();
  });

  test('a core can repair the town instead of an upgrade', async ({ page }) => {
    await open(page);
    // Wins repair, so a run reaches its core with a full town unless it was hurt: take 3 off.
    await page.evaluate(() => {
      const r = (window as unknown as { __swRun: { jump(j: string): void; hurt(n: number): void } })
        .__swRun;
      r.jump('upgrade');
      r.hurt(3);
    });
    await expect(tid(page, 'run-pick-mend')).toBeVisible();
    await tid(page, 'run-pick-mend').click();
    await expect(tid(page, 'run-take')).toHaveText(copy('flow.upgrade.repair'));
    await tid(page, 'run-take').click();
    expect(await stage(page)).toBe('chooseRegion');
    await expect(tid(page, 'run-strip')).toContainText('9/10'); // literal: numbers
  });

  test('the confirm key takes the chosen option', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Enter');
    await frames(page);
    await expect.poll(() => stage(page)).toBe('battle');
  });
});

for (const vp of VIEWPORTS) {
  test.describe(`run screens at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.phone ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}),
    });

    test('every screen fits, with 44 px tap targets', async ({ page }) => {
      await open(page);
      for (const jump of JUMPS) {
        await page.evaluate(
          (j) => (window as unknown as { __swRun: { jump(j: string): void } }).__swRun.jump(j),
          jump,
        );
        await frames(page);
        const overflows = await page.evaluate(() =>
          (window as unknown as { __swOverflows(): unknown[] }).__swOverflows(),
        );
        expect(overflows, `${jump} overflows`).toEqual([]);
        expect(await tapTargets(page), `${jump} tap targets`).toEqual([]);
        await shot(page, `run-flow/${jump}-${vp.name}`);
      }
    });
  });
}
