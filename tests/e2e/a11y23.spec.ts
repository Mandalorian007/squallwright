/**
 * a11y23 (panel23 P6, fixes #1 and #2):
 *   - Colour-blind: the Settings row saves, marks the root (`data-sw-cb`) live and holds over a
 *     reload.
 *   - Larger text (130 %): a rain battle's HUD (the weather chip, an aimed CONFIRM and its
 *     sublabel) and the How to play sheet fit at 390x844, 375x667 and 844x390, in en and es: no
 *     clipped text (`__swOverflows`), the How to play list ends above Got it.
 * Screenshots go to $A11Y23_SHOTS when set (with a deuteranopia emulation for the board shots).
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
  DEV_URL,
  frames,
  heroName,
  pastCalm,
  tapTile,
} from './helpers';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  legal(): Action[];
}
type Win = { __sw: { battle: Probe | null } };

const KEY = 'thunderclap:squallwright:settings';
const SHOTS = process.env.A11Y23_SHOTS;
const TAG = process.env.A11Y23_TAG ?? 'after';
const VIEWPORTS = [
  [390, 844],
  [375, 667],
  [844, 390],
] as const;

test.afterEach(() => setActiveLocale(null));

async function snap(page: Page, name: string, deut = false): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
  const cdp = deut ? await page.context().newCDPSession(page) : null;
  await cdp?.send('Emulation.setEmulatedVisionDeficiency', { type: 'deuteranopia' });
  await page.screenshot({ path: join(SHOTS, `${TAG}-${name}${deut ? '-deut' : ''}.png`) });
  await cdp?.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
  await cdp?.detach();
}

const overflows = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __swOverflows?: () => unknown[] }).__swOverflows?.() ?? [],
  );

/** A Reedwater rain battle, deployed and past its calm turn, so Drowned threaten the board. */
async function rainBattle(page: Page, lang: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=maps&map=reedbeds&hand=1&lang=${lang}`);
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Partial<Win>).__sw?.battle;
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
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
}

/** Select Wren, arm Bolt and aim at its first legal target, so CONFIRM shows its sublabel. */
async function aimBolt(page: Page): Promise<boolean> {
  const aims = (await page.evaluate(() => (window as unknown as Win).__sw.battle!.legal())).filter(
    (a): a is Extract<Action, { type: 'ability' }> => a.type === 'ability' && a.ability === 'bolt',
  );
  if (aims.length === 0) return false;
  await page.getByRole('button', { name: new RegExp(`^${heroName('wren')},`) }).tap();
  await frames(page);
  await page
    .locator('.sw-abtn:visible, .tc-region[data-region="cardLane"] > .sw-kit:visible')
    .first()
    .tap();
  await frames(page);
  await tapTile(page, [aims[0]!.x, aims[0]!.y]);
  await expect(page.locator('.sw-abil__confirm')).toBeVisible();
  await animationsDone(page);
  return true;
}

test.describe('a11y23 colour-blind setting', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the row saves, marks the root live and holds over a reload', async ({ page }) => {
    await boot(page, DEV_URL);
    await page.getByTestId('title-settings').click();
    const sheet = page.getByTestId('settings');
    await expect(sheet.getByTestId('set-cb-off')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).not.toHaveAttribute('data-sw-cb', /.*/);
    await sheet.getByTestId('set-cb-on').click();
    await expect(page.locator('html')).toHaveAttribute('data-sw-cb', 'on');
    const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).d, KEY);
    expect(saved).toMatchObject({ colourBlind: true });
    // The HUD tokens follow at once: the threat colour is the colour-blind one.
    const threat = () =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--sc-threat').trim(),
      );
    expect(await threat()).toBe('#e040fb'); // literal: the colour-blind threat token (game/a11y/cb.ts)
    await page.reload();
    await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
    await expect(page.locator('html')).toHaveAttribute('data-sw-cb', 'on');
    await page.getByTestId('title-settings').click();
    await page.getByTestId('set-cb-off').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-sw-cb', /.*/);
    expect(await threat()).not.toBe('#e040fb'); // literal: as above
  });
});

for (const [width, height] of VIEWPORTS) {
  for (const lang of ['en', 'es'] as const) {
    test.describe(`a11y23 larger text ${lang} ${width}x${height}`, () => {
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

      test('the rain battle HUD, an aimed CONFIRM and How to play fit', async ({ page }) => {
        test.setTimeout(180_000);
        setActiveLocale(lang);
        const text = process.env.A11Y23_TEXT ?? 'larger';
        const cb = TAG !== 'before';
        await page.addInitScript(
          ([k, t, c]) => {
            localStorage.setItem(
              k,
              JSON.stringify({
                v: 1,
                t: 1,
                d: { motion: 'auto', text: t, haptics: true, colourBlind: c },
              }),
            );
          },
          [KEY, text, cb] as const,
        );
        await rainBattle(page, lang);
        const vp = `${lang}-${width}x${height}`;
        const bad: string[] = [];
        const check = async (what: string) => {
          const o = await overflows(page);
          if (o.length) bad.push(`${what}: ${JSON.stringify(o)}`);
        };
        await check('battle');
        await snap(page, `battle-${vp}`, lang === 'en' && width === 390 && height === 844);
        if (await aimBolt(page)) {
          await check('aimed');
          await snap(page, `aimed-${vp}`, lang === 'en' && width === 390 && height === 844);
          await page.locator('.sw-abil__cancel').tap();
          await frames(page);
        }
        await page.getByRole('button', { name: copy('hud.pause.label') }).tap();
        await page.getByTestId('pause-howto').tap();
        const howto = page.getByTestId('howto');
        await expect(howto).toBeVisible();
        await animationsDone(page);
        await check('how to play');
        // The last row can be brought into view above Got it (the list scrolls or fits).
        const ends = await page.evaluate(() => {
          const list = document.querySelector<HTMLElement>('.sw-howto__list')!;
          list.scrollTop = list.scrollHeight;
          const last = list.lastElementChild!.getBoundingClientRect();
          const go = document.querySelector('[data-testid="howto-next"]')!.getBoundingClientRect();
          const box = list.getBoundingClientRect();
          return {
            lastBottom: last.bottom,
            listBottom: box.bottom,
            goTop: go.top,
            vh: innerHeight,
          };
        });
        await frames(page);
        expect(ends.lastBottom, JSON.stringify(ends)).toBeLessThanOrEqual(ends.listBottom + 1);
        expect(ends.listBottom, JSON.stringify(ends)).toBeLessThanOrEqual(ends.goTop + 1);
        expect(ends.goTop).toBeLessThan(ends.vh);
        await snap(page, `howto-${vp}`);
        expect(bad).toEqual([]);
      });
    });
  }
}
