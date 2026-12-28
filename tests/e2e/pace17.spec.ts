/**
 * pace17 (casual +2: "give each new hero its own battle with a calm practice turn"): on the calm
 * opening of Sluice and Reedbeds a practice beetle stands still (R-10.1c), and the help line asks
 * the new hero to try the trick on it. Sluice first names its ice and rocks once (casual #9).
 * Shots at 390×844 under docs/design/screens/local/pace17/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityName, boot, copy, copyPattern, DEV_URL, frames, heroName, shot } from './helpers';
import { anyOf } from './keys-b';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
type Win = { __sw: { battle: Probe | null } };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
  await frames(page);
}

/** A player who has finished battle 1 (and `throwPick` too for the lance lesson). */
async function asLesson(page: Page, map: string, seen: string[]): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate((seen) => {
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn', ...seen],
        finished: true,
      }),
    );
  }, seen);
  await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=pace17`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

/** Find a move (or none) then a cast by `hero` that sinks a practice beetle, and play the move. */
async function stepToLine(page: Page, hero: string, ability: string): Promise<Action> {
  const line = await page.evaluate(
    async ({ hero, ability }) => {
      const { loadContent } = (await import('/src/content/index.ts' as string)) as {
        loadContent(): unknown;
      };
      const { createRules } = (await import('/src/rules/index.ts' as string)) as {
        createRules(c: unknown): {
          applyAction(s: GameState, a: Action): { state: GameState; events: { type: string }[] };
          legalActions(s: GameState): Action[];
        };
      };
      const rules = createRules(loadContent());
      const s0 = (window as unknown as Win).__sw.battle!.state();
      const moves = rules.legalActions(s0).filter((a) => a.type === 'move' && a.unit === hero);
      for (const mv of [null, ...moves]) {
        const s1 = mv ? rules.applyAction(s0, mv).state : s0;
        for (const a of rules.legalActions(s1)) {
          if (a.type !== 'ability' || a.unit !== hero || a.ability !== ability) continue;
          const ev = rules.applyAction(s1, a).events;
          if (ev.some((e) => e.type === 'houseHit')) continue;
          // kit17: Rime hits a beetle for 2 and freezes it rather than killing it (a beetle:
          // tidy18, not a hero frozen to shield it).
          const foe = (id: unknown) =>
            s1.battle?.units.find((u) => u.id === id)?.side === 'drowned';
          const hit = (e: { type: string; unit?: unknown }) =>
            e.type === 'death' ||
            e.type === 'fall' ||
            (ability === 'rime' && e.type === 'freeze' && foe(e.unit));
          if (ev.some(hit)) return { mv, a };
        }
      }
      return null;
    },
    { hero, ability },
  );
  expect(line).not.toBeNull();
  if (line!.mv) {
    await page.evaluate((mv) => (window as unknown as Win).__sw.battle!.dispatch(mv), line!.mv);
    await idle(page);
  }
  return line!.a;
}

test('Sluice: the calm turn asks for one practice throw, then names the ice and rocks', async ({
  page,
}) => {
  await asLesson(page, 'sluice', []);
  // First the board's two odd tiles, one of each pointed at; a tap on the line moves on.
  await expect(help(page)).toHaveText(copy('cues.boardNote'));
  await shot(page, 'pace17/01-sluice-board-note');
  await page.locator('.sw-read[data-help]').click();
  await expect(help(page)).toHaveText(copy('cues.throwPractice'));
  await shot(page, 'pace17/02-sluice-calm-practice');
  await page.getByRole('button', { name: new RegExp(`^${heroName('osric')},`) }).click();
  // tidy18: picked, the line moves on: the beetle is not in line yet, so where to move ...
  // hero29: ... and a gold tile sets the chasm drop up, so the line says what the gold tile is.
  await expect(help(page)).toHaveText(copy('battle.setup.drop', { what: abilityName('gust') }));
  await shot(page, 'pace17/03-sluice-osric-picked');
  const cast = await stepToLine(page, 'osric', 'gust');
  // ... then, in line, the aim step.
  await expect(help(page)).toHaveText(copy('cues.throwAimPractice'));
  await shot(page, 'pace17/03b-sluice-osric-aim');
  await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), cast);
  await idle(page);
  await expect(help(page)).not.toHaveText(
    anyOf(copyPattern('cues.throwPractice'), copyPattern('cues.throwAimPractice')),
  );
  await shot(page, 'pace17/04-sluice-thrown');
});

test('Reedbeds: the calm turn asks for one practice lance on two beetles in a line', async ({
  page,
}) => {
  await asLesson(page, 'reedbeds', ['throwPick', 'throwAim']);
  await expect(help(page)).toHaveText(copy('cues.lancePractice'));
  await shot(page, 'pace17/05-reedbeds-calm-practice');
  await page.getByRole('button', { name: new RegExp(`^${heroName('hesper')},`) }).click();
  await expect(help(page)).toHaveText(
    copyPattern('model.moveTo', { who: heroName('hesper') }, { anchor: true }),
  );
  const cast = await stepToLine(page, 'hesper', 'rime');
  await expect(help(page)).toHaveText(copy('cues.lanceAimPractice'));
  await shot(page, 'pace17/05b-reedbeds-hesper-aim');
  await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), cast);
  await idle(page);
  await expect(help(page)).not.toHaveText(
    anyOf(copyPattern('cues.lancePractice'), copyPattern('cues.lanceAimPractice')),
  );
  await shot(page, 'pace17/06-reedbeds-lanced');
});
