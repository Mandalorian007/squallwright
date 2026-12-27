/**
 * onboard13 (audit #9, #10, #15): the first minute on a phone, cold.
 *   - Title → START is one tap into battle 1, with no card over the board: the first line is the
 *     red-badge callout, read before the first action, pointing at a real threat.
 *   - A tap on the line brings "Tap Wren"; picking her brings the move line, naming her.
 *   - Every Drowned attack in the enemy turn is a readable beat of its own (ATTACK_BEAT).
 * Shots at 390×844 under docs/design/screens/local/onboard13/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  boot,
  copy,
  copyPattern,
  copyStart,
  DEV_URL,
  frames,
  heroName,
  pastCalm,
  shot,
} from './helpers';
import { anyOf } from './keys-b';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  beats(): { types: string[]; seconds: number }[];
}
type Win = { __sw: { battle: Probe | null } };

/** Mirrors ATTACK_BEAT in src/fx/durations.ts (queue seconds per Drowned attack). */
const ATTACK_BEAT = 0.8;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

test('first launch: one tap into battle 1, the red badges first, then Wren', async ({ page }) => {
  await boot(page, DEV_URL);
  await shot(page, 'onboard13/01-title');
  await page.getByTestId('start').click();
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  // No card over battle 1: the line under the board teaches.
  await expect(page.getByTestId('intro-card')).toHaveCount(0);
  // calm16 (R-10.1b): turn 1 is a calm set-up turn with one short line; the cues start on turn 2.
  await expect(help(page)).toHaveText(copy('model.calm.rise'));
  await shot(page, 'onboard13/02a-battle1-calm');
  await pastCalm(page);
  await expect(help(page)).toHaveText(copyStart('tutorial.intents'));
  await shot(page, 'onboard13/02-battle1-red-badges');
  // A tap on the line: the next cue names the hero to pick.
  await page.locator('.sw-read[data-help]').click();
  await expect(help(page)).toHaveText(copy('tutorial.selectWright'));
  await shot(page, 'onboard13/03-tap-wren');
  await page.getByRole('button', { name: new RegExp(`^${heroName('wren')},`) }).click();
  // flow15's short line (10 words or fewer): "Move: tap a lit tile. Bolt: tap the marked Drowned."
  await expect(help(page)).toHaveText(
    anyOf(
      copyPattern('battle.peek.line', {}, { anchor: true }),
      copyPattern('battle.peek.house', {}, { anchor: true }),
    ),
  );
  await shot(page, 'onboard13/04-wren-picked');
});

test('every Drowned attack gets a readable beat of its own', async ({ page }) => {
  await boot(page, `${DEV_URL}?scene=battle&seed=13`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  await pastCalm(page);
  await page.evaluate(() =>
    (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' } as Action),
  );
  await page.waitForFunction(() =>
    (window as unknown as Win).__sw.battle!.beats().some((b) => b.types.includes('attack')),
  );
  await shot(page, 'onboard13/05-enemy-beat');
  await idle(page);
  const beats = await page.evaluate(() => (window as unknown as Win).__sw.battle!.beats());
  const attacks = beats.filter((b) => b.types.includes('attack'));
  expect(attacks.length).toBeGreaterThan(0);
  for (const b of attacks) expect(b.seconds).toBeGreaterThanOrEqual(ATTACK_BEAT - 1e-6);
});
