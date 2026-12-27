/**
 * intro10 (critic9 P1): a later turn's intro card opens the moment the Drowned turn settles, not
 * ~2 s after the "Your turn" sweep with the hero bar already live. A Gale Cliffs battle staged so
 * turn 2 draws a new kind of weather: after End turn, every frame is logged; the first frame the
 * board is the player's again (turn 2, playback done) already has the card up, and no tap reaches
 * the board until it is closed. Dev server (`window.__sw`).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/intro10/.
 */
import type { Action, GameState } from '../../src/rules/types';
import { expect, INTRO_KINDS, test } from './fixtures';
import { animationsDone, boot, DEV_URL, shot } from './helpers';
import { tapHeroUnder } from './keys-b';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      busy(): boolean;
      legal(): Action[];
      dispatch(a: Action): unknown;
      selection(): { unit: string | null };
    } | null;
    keep(state: GameState): void;
  };
  __intro10: { turn: number; busy: boolean; card: boolean; phase: string }[];
}

test.use({
  introsSeen: false,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test('a new turn opens its card on the settle, before the hero bar takes a tap', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await boot(page, DEV_URL);
  await page.evaluate(() => localStorage.clear());
  await boot(page, DEV_URL);
  // A Gale Cliffs first battle whose turn 2 draws a different weather from turn 1.
  const staged = await page.evaluate(async () => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): {
        newRun(o: { seed: string; mode: 'standard'; date: null }): GameState;
        applyAction(s: GameState, a: unknown): { state: GameState };
        legalActions(s: GameState): Action[];
      };
    };
    const rules = createRules(loadContent());
    for (let i = 0; i < 200; i++) {
      let s = rules.newRun({ seed: `intro10-${i}`, mode: 'standard', date: null });
      s = rules.applyAction(s, { type: 'chooseRegion', region: 'gale-cliffs' }).state;
      // Deploy each wright on the first tile offered; the first card is drawn after.
      for (let n = 0; n < 6 && s.battle?.phase === 'deploy'; n++) {
        const a = rules.legalActions(s).find((x) => x.type === 'deploy');
        if (!a) break;
        s = rules.applyAction(s, a).state;
      }
      if (s.battle?.phase === 'deploy') s = rules.applyAction(s, { type: 'confirmDeploy' }).state;
      const al = s.battle?.almanac;
      const now = al?.current?.kind;
      const next = al?.deck[0];
      if (s.battle?.phase === 'player' && now && next && now !== next && next !== 'calm') {
        (window as unknown as Win).__sw.keep(s);
        return { seed: i, now, next };
      }
    }
    return null;
  });
  expect(staged).not.toBeNull();
  // onboard13: a run's first battle on a fresh profile is the taught one and shows no card, and a
  // weather card only rides on a battle's first card (audit #9). So play it as a player who has
  // finished battle 1 and met everything but turn 2's weather: that card is this battle's first.
  await page.evaluate(
    ({ kinds, next }) => {
      const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
      const seen = kinds.filter((k) => k !== `weather:${next}`);
      localStorage.setItem('thunderclap:squallwright:intros', env({ version: 1, seen }));
      localStorage.setItem(
        'thunderclap:squallwright:tutorial',
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
      );
    },
    { kinds: INTRO_KINDS, next: staged!.next },
  );
  await boot(page, DEV_URL);
  await page.getByTestId('continue').click();
  const card = page.getByTestId('intro-card');
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await expect(card).toHaveCount(0);

  // Log every frame from End turn on.
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.__intro10 = [];
    const tick = () => {
      const b = w.__sw.battle;
      const s = b?.state().battle;
      w.__intro10.push({
        turn: s?.turn ?? -1,
        busy: !!b?.busy(),
        card: !!document.querySelector('[data-testid="intro-card"]'),
        phase: s?.phase ?? '',
      });
      if (w.__intro10.length < 2000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const b = w.__sw.battle!;
    b.dispatch({ type: 'endTurn' } as Action);
  });
  await expect(card).toHaveCount(1, { timeout: 20_000 });
  await shot(page, 'intro10/turn2-card-390x844');
  const log = await page.evaluate(() => (window as unknown as Win).__intro10);
  const settled = log.findIndex((f) => f.turn === 2 && f.phase === 'player' && !f.busy);
  expect(settled).toBeGreaterThan(0);
  // The settle's own frame (or the next, as the rAF and the scene's update interleave) has it.
  expect(log.slice(settled, settled + 2).some((f) => f.card)).toBe(true);

  // A tap on a hero under the card never picks them; the card closes on its own tap.
  // The card's tap guard (INTRO_GUARD_MS) is over once its pop-in has finished.
  await animationsDone(page);
  await tapHeroUnder(page, card);
  expect(
    await page.evaluate(() => (window as unknown as Win).__sw.battle?.selection().unit ?? null),
  ).toBeNull();
  await expect(card).toHaveCount(0);
});
