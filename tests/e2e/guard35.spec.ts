/**
 * guard35 (panel 23j-a #1, #3), upright on a phone, following the Hint through real turns:
 *  1. When the Hint says nobody has anything useful left, one End turn tap ends the turn (no
 *     "End turn?" confirm over the Hint's "nothing useful left").
 *  2. The hidden ★ live line (bonus-say) is the battle's: none on the title, at most one in a
 *     battle, none after going back to the title, and never the old "Hint plays safe".
 *
 * No hub contact: the stubbed dev build only. Screenshots go to GUARD35_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  hinted(): Action | null;
}
interface Win {
  __sw: { battle: Probe | null; toTitle(): Promise<void> };
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.GUARD35_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function seen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const env = (v: unknown) => JSON.stringify({ v: 1, t: 1, d: v });
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      env({ motion: 'auto', text: 'normal', haptics: true }),
    );
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn'],
        finished: true,
      }),
    );
  });
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
  await frames(page);
}

async function clearCards(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
}

const phase = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone');
const turnOf = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.turn ?? -1);
const says = (page: Page) => page.locator('[data-testid="bonus-say"]');
const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');
const hintBtn = (page: Page) => page.locator('.sw-ctl__hint');
const endBtn = (page: Page) => page.locator('button.sw-end__btn');

/** Heroes with a legal move or ability left and their ability unused (End turn's count). */
const canAct = (page: Page) =>
  page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const ids = new Set<string>();
    for (const a of b.legal())
      if ((a.type === 'move' || a.type === 'ability') && 'unit' in a) ids.add(a.unit as string);
    return b
      .state()
      .battle!.units.filter((u) => ids.has(u.id) && !u.acted && !u.frozen)
      .map((u) => u.id);
  });

/** "…: nothing useful left." and its kin, with the head and names cut away. */
const NOTHING = [
  copy('hint.idleShort', { head: '', names: '' })
    .replace(/^[\s:]+/, '')
    .trim(),
  copy('hint.idleAll', { head: '' }).trim(),
  copy('hint.idle', { head: '', names: '', n: 1 }).split(':').at(-1)!.trim(),
];
const ASK = copy('hud.end.ask');
const HELPLESS = copy('hint.helpless', { n: 1 }).split(' ')[0]!;

interface Tally {
  /** End turns tapped with heroes free under the Hint's "nothing useful". */
  oneTap: number;
  log: string[];
}

async function sayCount(page: Page, where: string, max: number, tally: Tally): Promise<void> {
  const n = await says(page).count();
  tally.log.push(`  bonus-say ${where}: ${n}`);
  expect(n, `${where}\n${tally.log.join('\n')}`).toBeLessThanOrEqual(max);
  if (n > 0)
    for (const t of await says(page).allTextContents()) {
      expect(t).not.toContain('plays safe');
      expect(t).not.toContain('no arriesga');
    }
}

/** Follow the Hint; when it says nothing useful is left, tap End turn once, for real. */
async function follow(page: Page, turns: number, tally: Tally): Promise<void> {
  for (let t = 0; t < turns && (await phase(page)) === 'player'; t++) {
    const turn = await turnOf(page);
    let line = '';
    for (let n = 0; n < 8 && (await phase(page)) === 'player'; n++) {
      let step: Action | null = null;
      for (let k = 0; k < 2; k++) {
        const btn = hintBtn(page);
        if (!(await btn.isVisible()) || !(await btn.isEnabled())) break;
        await btn.tap();
        await frames(page);
        await page.waitForTimeout(120);
        line = (
          (await help(page)
            .textContent()
            .catch(() => '')) ?? ''
        ).trim();
        const act = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
        tally.log.push(`T${turn} ${line}`);
        if (act && (act.type === 'move' || act.type === 'ability')) {
          step = act;
          if (await page.getByTestId('hint-pin').isVisible()) break;
        } else break;
      }
      await sayCount(page, `T${turn}`, 1, tally);
      if (!step) break;
      await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), step);
      await idle(page);
      await clearCards(page);
    }
    if ((await phase(page)) !== 'player') break;
    const free = await canAct(page);
    const nothing = NOTHING.some((x) => x && line.includes(x)) && !line.includes(HELPLESS);
    if (nothing && free.length > 0) {
      // 1. One tap: no "End turn?" confirm.
      if (tally.oneTap === 0) await snap(page, `nothing-T${turn}`);
      await endBtn(page).tap();
      await frames(page);
      const asked = ((await endBtn(page).textContent()) ?? '').includes(ASK);
      if (asked) await snap(page, `asked-T${turn}`);
      expect(asked, `End turn asked after "${line}" (${free.join(', ')} free)`).toBe(false);
      await page.waitForFunction((n) => {
        const b = (window as unknown as Win).__sw.battle!;
        if (b.busy()) b.skip();
        const s = b.state().battle;
        return !b.busy() && (s?.phase !== 'player' || s.turn > n);
      }, turn);
      tally.oneTap++;
      tally.log.push(`  one tap ended T${turn} (${free.join(', ')} free)`);
    } else {
      await idle(page);
      await page.evaluate(() =>
        (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' }),
      );
      await page.waitForFunction((n) => {
        const b = (window as unknown as Win).__sw.battle!;
        if (b.busy()) b.skip();
        const s = b.state().battle;
        return !b.busy() && (s?.phase !== 'player' || s.turn > n);
      }, turn);
    }
    await clearCards(page);
  }
}

test('Hint says nothing useful: one End turn tap; one ★ live line, battle only', async ({
  page,
}) => {
  test.setTimeout(420_000);
  await seen(page);
  const tally: Tally = { oneTap: 0, log: [] };
  await boot(page, DEV_URL);
  await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
  await sayCount(page, 'title (cold)', 0, tally);
  for (const [map, seed] of [
    ['sluice', 3],
    ['reedbeds', 5],
    ['the-spit', 2],
  ] as const) {
    await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=${seed}`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await clearCards(page);
    tally.log.push(`-- ${map} ${seed}`);
    await follow(page, 8, tally);
    await sayCount(page, `${map} end`, 1, tally);
    // 2. Back to the title from the battle, in place: the line goes with the battle.
    await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
    await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
    await frames(page);
    await sayCount(page, `title after ${map}`, 0, tally);
    if (tally.oneTap > 0) break;
  }
  const log = tally.log.join('\n');
  test.info().annotations.push({ type: 'guard35', description: log });
  expect(tally.oneTap, log).toBeGreaterThan(0);
});

for (const lang of ['en', 'es']) {
  test(`Daily (${lang}), twice: one ★ live line in battle, none on the title`, async ({ page }) => {
    test.setTimeout(420_000);
    await seen(page);
    const tally: Tally = { oneTap: 0, log: [] };
    await boot(page, `${DEV_URL}?lang=${lang}`);
    await sayCount(page, 'title', 0, tally);
    for (const round of [1, 2]) {
      await page.getByTestId('daily').click();
      await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
      await page.waitForFunction(
        () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
      );
      await clearCards(page);
      await follow(page, 12, tally);
      await sayCount(page, `daily ${round} end`, 1, tally);
      await snap(page, `daily-${lang}-${round}-end`);
      await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
      await expect(page.locator('#app[data-scene="title"]')).toBeAttached();
      await frames(page);
      // panel23j-b #3: six stale lines over a session, "★ En riesgo: Pista no arriesga".
      await sayCount(page, `title after daily ${round}`, 0, tally);
    }
    await snap(page, `title-${lang}-after`);
    test.info().annotations.push({ type: 'guard35', description: tally.log.join('\n') });
  });
}
