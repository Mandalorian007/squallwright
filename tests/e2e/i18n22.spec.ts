/**
 * i18n22: the game in Spanish (`?lang=es`) and the pseudo-locale (`?lang=xx`, accented and 30%
 * longer, for fit only).
 *   - es: the first tutorial step plays from the copy table, in Spanish, and <html lang> says so.
 *   - es and xx: title, settings, region map, battle HUD, result card, records and a story card
 *     show no overflow (`window.__swOverflows`) at 390x844 and at 844x390.
 * Copy is asserted through the copy helpers with the Node side switched to the page's locale.
 * Screenshots (es, 390x844) go to $I18N_SHOTS when it is set (git-ignored shots otherwise).
 */
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  copy,
  copyPattern,
  copyStart,
  DEV_URL,
  frames,
  heroName,
  pastCalm,
  screen,
  shot,
} from './helpers';
import { anyOf } from './keys-b';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  legal(): Action[];
}
type Win = { __sw: { battle: Probe | null; toTitle(): Promise<void> } };

const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true });
test.afterEach(() => setActiveLocale(null));

const tid = (page: Page, id: string) => page.getByTestId(id);
const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

/** A screenshot for the hand-back, or the usual git-ignored one. */
async function snap(page: Page, name: string): Promise<void> {
  const dir = process.env.I18N_SHOTS;
  if (!dir) {
    await shot(page, `i18n22/${name}`);
    return;
  }
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

/** Overflows on the current screen at both phone shapes, labelled; back to portrait after. */
async function fits(page: Page, label: string, out: string[]): Promise<void> {
  for (const vp of [PORTRAIT, LANDSCAPE]) {
    await page.setViewportSize(vp);
    await frames(page);
    await animationsDone(page);
    await frames(page);
    const o = await page.evaluate(
      () => (window as unknown as { __swOverflows?: () => unknown[] }).__swOverflows?.() ?? [],
    );
    if (o.length) out.push(`${label} ${vp.width}x${vp.height}: ${JSON.stringify(o)}`);
  }
  await page.setViewportSize(PORTRAIT);
  await frames(page);
}

/** Skip the tutorial so Start opens the run (the records21 set-up). */
async function veteran(page: Page, lang: string): Promise<void> {
  await boot(page, `${DEV_URL}?lang=${lang}`);
  await page.evaluate(() => {
    localStorage.clear();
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
  await boot(page, `${DEV_URL}?lang=${lang}`);
}

/** Win the battle on screen: deploy, clear the shore, one move (records21's way). */
async function winBattle(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (!b) return false;
      if (b.busy()) {
        b.skip();
        return false;
      }
      const s = b.state().battle;
      if (s?.phase === 'player' && b.legal().some((a) => a.type === 'move')) return true;
      if (s?.phase === 'deploy') {
        const a = b.legal()[0];
        if (a) b.dispatch(a);
      }
      return false;
    },
    undefined,
    { timeout: 60_000, polling: 100 },
  );
  await pastCalm(page);
}

async function finish(page: Page): Promise<void> {
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    s.stats.housesHit = 1;
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      return b?.state().battle?.phase === 'won';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
}

test('es: the first tutorial step, in Spanish from the copy table', async ({ page }) => {
  setActiveLocale('es');
  await boot(page, `${DEV_URL}?lang=es`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(tid(page, 'start')).toHaveText(copy('title.start'));
  expect(copy('title.start')).toBe('Jugar'); // the Node side really reads Spanish
  await snap(page, 'es-title-390x844');
  await tid(page, 'start').click();
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
  await expect(help(page)).toHaveText(copy('model.calm.rise'));
  await pastCalm(page);
  await expect(help(page)).toHaveText(copyStart('tutorial.intents'));
  await page.locator('.sw-read[data-help]').click();
  await expect(help(page)).toHaveText(copy('tutorial.selectWright'));
  await page.getByRole('button', { name: new RegExp(`^${heroName('wren')},`) }).click();
  await expect(help(page)).toHaveText(
    anyOf(
      copyPattern('battle.peek.line', {}, { anchor: true }),
      copyPattern('battle.peek.house', {}, { anchor: true }),
    ),
  );
  await snap(page, 'es-battle-390x844');
});

for (const lang of ['es', 'xx'] as const) {
  test(`${lang}: every key screen fits both phone shapes`, async ({ page }) => {
    test.setTimeout(240_000);
    setActiveLocale(lang);
    const bad: string[] = [];
    await veteran(page, lang);
    await expect(screen(page, 'title')).toBeAttached();
    await fits(page, 'title', bad);

    await tid(page, 'title-settings').click();
    await expect(tid(page, 'settings')).toBeVisible();
    await expect(tid(page, 'set-lang-es')).toBeVisible();
    await fits(page, 'settings', bad);
    await tid(page, 'set-done').click();
    await expect(tid(page, 'settings')).toHaveCount(0);

    await tid(page, 'start').click();
    await expect(screen(page, 'run')).toBeAttached();
    await expect(tid(page, 'run-set-out')).toBeVisible();
    await fits(page, 'region map', bad);
    await tid(page, 'run-region-reedwater').click();
    await tid(page, 'run-set-out').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await winBattle(page);
    await fits(page, 'battle HUD', bad);
    await finish(page);
    const go = page.getByRole('button', {
      name: anyOf(
        copyPattern('words.go.continue'),
        copyPattern('runView.go.battle', { n: 2 }),
        copyPattern('words.go.seeRun'),
      ),
    });
    await expect(go).toBeVisible({ timeout: 20_000 });
    await fits(page, 'result card', bad);
    if (lang === 'es') await snap(page, 'es-result-390x844');

    await page.evaluate(() => (window as unknown as Win).__sw.toTitle());
    await expect(tid(page, 'title-records')).toBeVisible();
    await tid(page, 'title-records').click();
    await expect(tid(page, 'records')).toBeVisible();
    await fits(page, 'records', bad);

    await boot(page, `${DEV_URL}?scene=story&id=boss:rime-fens&done=3&lang=${lang}`);
    await expect(screen(page, 'dev:story')).toBeAttached();
    await page.waitForTimeout(600); // the first line types in
    await fits(page, 'story card', bad);

    expect(bad).toEqual([]);
  });
}
