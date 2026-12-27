/**
 * intro9 (critic8 P1): a battle's intro cards open before the board takes its first tap. A saved
 * run at the Reedwater's boss, opened by the title's Continue on a fresh profile, shows ONE card
 * (the boss first, with whatever else is due merged into it) the moment the battle is up. A tap
 * in the card's first moments is swallowed, one tap closes it once settled (and never picks a
 * hero), and no second card follows on that turn. Dev server (`window.__sw`).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/intro9/.
 */
import type { GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, screen, shot } from './helpers';
import { tapHeroUnder } from './keys-b';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      selection(): { unit: string | null };
      legal(): unknown[];
    } | null;
    keep(state: GameState): void;
  };
}

test.use({
  introsSeen: false,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test('the boss battle opens on one merged card, before any input', async ({ page }) => {
  await boot(page, DEV_URL);
  await page.evaluate(() => localStorage.clear());
  await boot(page, DEV_URL);
  // Stage a run at the Reedwater's boss (battle 1 won, Continue taken) on the real rules.
  const staged = await page.evaluate(async () => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): {
        newRun(o: { seed: string; mode: 'standard'; date: null }): GameState;
        applyAction(s: GameState, a: unknown): { state: GameState };
      };
    };
    const rules = createRules(loadContent());
    let s = rules.newRun({ seed: 'intro9', mode: 'standard', date: null });
    s = rules.applyAction(s, { type: 'chooseRegion', region: 'reedwater' }).state;
    // flow15: the Reedwater's three lesson battles come before its boss.
    while (s.battle?.mapId !== 'mill-dam' && s.run?.stage !== 'chooseRegion') {
      s.battle!.phase = 'won';
      s.run!.stage = 'reward';
      s = rules.applyAction(s, { type: 'continue' }).state;
    }
    (window as unknown as Win).__sw.keep(s);
    return { map: s.battle?.mapId ?? null, stage: s.run?.stage };
  });
  expect(staged).toEqual({ map: 'mill-dam', stage: 'battle' });
  await boot(page, DEV_URL);

  const card = page.getByTestId('intro-card');
  // The instant the card is attached, a tap lands on it (as a tap meant for the board would, the
  // frame the card pops in): it must be swallowed, not taken as "Got it".
  await page.evaluate(() => {
    const w = window as unknown as { __intro9: { swallowed: boolean | null } };
    w.__intro9 = { swallowed: null };
    const obs = new MutationObserver(() => {
      const el = document.querySelector<HTMLElement>('[data-testid="intro-card"]');
      if (!el) return;
      obs.disconnect();
      const at = { bubbles: true, clientX: 195, clientY: 640, pointerType: 'touch' };
      el.dispatchEvent(new PointerEvent('pointerdown', at));
      el.dispatchEvent(new PointerEvent('pointerup', at));
      el.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
      w.__intro9.swallowed = el.isConnected;
    });
    obs.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByTestId('continue').click();
  // The card is up as soon as the battle is: there is no moment the board alone takes a tap.
  await page.waitForFunction(
    () => document.querySelector('#app')?.getAttribute('data-scene') === 'battle',
  );
  await expect(card).toHaveCount(1, { timeout: 1_000 });
  expect(
    await page.evaluate(
      () => (window as unknown as { __intro9: { swallowed: boolean | null } }).__intro9.swallowed,
    ),
  ).toBe(true);
  const kinds = ((await card.getAttribute('data-kinds')) ?? '').split(' ');
  expect(kinds[0]).toBe('dredger');
  expect(kinds.length).toBeLessThanOrEqual(2);
  await expect(card.locator('.sw-intro__sec')).toHaveCount(kinds.length);
  await expect(page.getByTestId('intro-go')).toHaveCount(1);
  await shot(page, 'intro9/boss-entry-390x844');

  // Once it has settled, one tap closes it: the tap stops on the card (no hero picked), and no
  // second card follows this turn.
  // The card's tap guard (INTRO_GUARD_MS) is over once its pop-in has finished.
  await animationsDone(page);
  await tapHeroUnder(page, card);
  await expect(card).toHaveCount(0);
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle?.selection().unit ?? null),
  ).toBeNull();
  await page.waitForTimeout(2_000); // sleep-ok: negative check, nothing marks "no card queued"
  await expect(card).toHaveCount(0);
  await expect(screen(page, 'battle')).toBeAttached();
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.turn),
  ).toBe(1);
});
