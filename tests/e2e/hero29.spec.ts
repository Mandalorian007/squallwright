/**
 * hero29 (panels 23d, 23e: nobody lined up Gust's chasm drop, and Hint never set one up).
 *
 *  1. The Sluice (battle 2), calm turn: Osric picked, the tiles his Gust would drop the practice
 *     beetle from wear gold, and the one help line says what a gold tile is. Tapped there and
 *     cast, the beetle goes over: OFF THE EDGE!, on Osric's first throw.
 *  2. Hint on that turn points at a gold tile (the drop), not at a rim slam.
 *  3. Spanish, reduced motion: the same line in Spanish; the marks are still (no pulse to lose).
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HERO29_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityName, boot, copy, DEV_URL, frames, heroName, tapTile } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  selection(): { unit: string | null; armed: Action | null };
  hinted(): Action | null;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}
interface Setup {
  x: number;
  y: number;
  kind: 'drop' | 'shatter';
  ability: string;
  target: { x: number; y: number };
}

test.afterEach(() => setActiveLocale(null));
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.HERO29_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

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

/** A player who has finished battle 1, on The Sluice's calm turn. */
async function sluice(page: Page, query = ''): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  });
  await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=hero29${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  // The board note (ice and rocks) goes on a tap; the practice line follows.
  const note = page.locator('.sw-read[data-help]');
  if ((await help(page).textContent()) === copy('cues.boardNote')) await note.click();
  await expect(help(page)).toHaveText(copy('cues.throwPractice'));
}

/** Osric's set-up tiles, from the game's own module on the live state. */
const setupsOf = (page: Page): Promise<Setup[]> =>
  page.evaluate(async () => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): unknown;
    };
    const { setupsFor } = (await import('/src/scenes/setups.ts' as string)) as {
      setupsFor(r: unknown, s: GameState, l: Action[], u: string): Setup[];
    };
    const b = (window as unknown as Win).__sw.battle!;
    return setupsFor(createRules(loadContent()), b.state(), b.legal(), 'osric');
  });

const pickOsric = (page: Page) =>
  page.getByRole('button', { name: new RegExp(`^${heroName('osric')},`) }).click();

test('Sluice, calm turn: a gold tile sets the drop up, and the first throw goes off the edge', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await sluice(page);
  await pickOsric(page);
  const setups = await setupsOf(page);
  expect(setups.length).toBeGreaterThan(0);
  expect(setups.every((s) => s.kind === 'drop' && s.ability === 'gust')).toBe(true);
  // The one line says what the gold tile is for.
  await expect(help(page)).toHaveText(copy('battle.setup.drop', { what: abilityName('gust') }));
  expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
  await snap(page, '01-osric-picked-gold-tile-390x844');

  // One tap on the gold tile: Osric walks there.
  const go = setups[0]!;
  await tapTile(page, [go.x, go.y]);
  await idle(page);
  const at = await page.evaluate(() => {
    const u = (window as unknown as Win).__sw
      .battle!.state()
      .battle!.units.find((x) => x.id === 'osric')!;
    return { x: u.x, y: u.y };
  });
  expect(at).toEqual({ x: go.x, y: go.y });
  // In line now: the practice line's aim step, and no gold tile is left to explain.
  await expect(help(page)).toHaveText(copy('cues.throwAimPractice'));
  expect(await setupsOf(page)).toEqual([]);
  await snap(page, '02-osric-in-line-390x844');

  // The throw, by hand: tap the beetle, then Confirm. Over the pond's end and in.
  await tapTile(page, [go.target.x, go.target.y]);
  const confirm = page.locator('button.sw-abil__confirm');
  await expect(confirm).toBeVisible();
  await confirm.tap();
  const word = page.locator('.sw-pop:not([hidden])', { hasText: copy('hook.moment.overEdge') });
  await expect(word).toBeVisible({ timeout: 10_000 });
  await snap(page, '03-off-the-edge-390x844');
  await idle(page);
  const left = await page.evaluate(
    () =>
      (window as unknown as Win).__sw
        .battle!.state()
        .battle!.units.filter((u) => u.side === 'drowned' && u.hp > 0).length,
  );
  expect(left).toBe(0);
});

test('Sluice, calm turn: Hint points at the gold tile (the drop), not a rim slam', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await sluice(page);
  await pickOsric(page);
  const setups = await setupsOf(page);
  await page.locator('.sw-ctl__hint').tap();
  await frames(page);
  const hinted = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
  expect(hinted).toMatchObject({ type: 'move', unit: 'osric' });
  const to = hinted as { x: number; y: number };
  expect(setups.some((s) => s.x === to.x && s.y === to.y)).toBe(true);
  await snap(page, '04-hint-goes-for-the-drop-390x844');
});

test.describe('es, reduced motion', () => {
  test('the line is Spanish and the gold tile holds still', async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    setActiveLocale('es');
    await boot(page, DEV_URL);
    await page.evaluate(() => {
      const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
      localStorage.setItem(
        'thunderclap:squallwright:tutorial',
        env({
          version: 1,
          seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
          finished: true,
        }),
      );
    });
    await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=hero29&lang=es`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    if ((await help(page).textContent()) === copy('cues.boardNote'))
      await page.locator('.sw-read[data-help]').click();
    await pickOsric(page);
    expect((await setupsOf(page)).length).toBeGreaterThan(0);
    await expect(help(page)).toHaveText(copy('battle.setup.drop', { what: abilityName('gust') }));
    expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    await snap(page, '05-es-reduced-motion-390x844');
  });
});

test('Reedbeds: a frozen Drowned out of reach lights blue tiles to shatter it from', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn', 'throwPick', 'throwAim'],
        finished: true,
      }),
    );
  });
  await boot(page, `${DEV_URL}?scene=battle&map=reedbeds&seed=hero29`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  // Hesper's lance freezes a beetle (a move first if she needs one); then find the hero whose
  // walk sets the shatter up.
  const found = await page.evaluate(async () => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): {
        applyAction(s: GameState, a: Action): { state: GameState; events: { type: string }[] };
        legalActions(s: GameState): Action[];
      };
    };
    const { setupsFor } = (await import('/src/scenes/setups.ts' as string)) as {
      setupsFor(r: unknown, s: GameState, l: Action[], u: string): Setup[];
    };
    const rules = createRules(loadContent());
    const s0 = (window as unknown as Win).__sw.battle!.state();
    const moves = rules.legalActions(s0).filter((a) => a.type === 'move' && a.unit === 'hesper');
    for (const mv of [null, ...moves]) {
      const s1 = mv ? rules.applyAction(s0, mv).state : s0;
      for (const a of rules.legalActions(s1)) {
        if (a.type !== 'ability' || a.unit !== 'hesper') continue;
        const r = rules.applyAction(s1, a);
        if (!r.events.some((e) => e.type === 'freeze')) continue;
        for (const hero of ['wren', 'osric']) {
          const su = setupsFor(rules, r.state, rules.legalActions(r.state), hero);
          if (su.some((x) => x.kind === 'shatter') && !su.some((x) => x.kind === 'drop'))
            return { mv, a, hero, ability: su[0]!.ability };
        }
      }
    }
    return null;
  });
  expect(found, 'a freeze that leaves a shatter set-up').not.toBeNull();
  for (const a of [found!.mv, found!.a]) {
    if (!a) continue;
    await page.evaluate((x) => (window as unknown as Win).__sw.battle!.dispatch(x), a);
    await idle(page);
  }
  await page
    .getByRole('button', { name: new RegExp(`^${heroName(found!.hero as 'wren' | 'osric')},`) })
    .click();
  await expect(help(page)).toHaveText(
    copy('battle.setup.shatter', { what: abilityName(found!.ability as 'bolt' | 'gust') }),
  );
  await snap(page, '06-shatter-blue-tiles-390x844');
});
