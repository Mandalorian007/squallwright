/**
 * fix24a (panel23b): the re-panel's fixes that need the real page.
 *   - N4: Larger text never draws a battle HUD label smaller than Normal does (the chrome's 110 %
 *     cap is a ceiling on growth, never a cut below the base).
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames, pastCalm } from './helpers';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  legal(): Action[];
}
type Win = { __sw: { battle: Probe | null } };

const KEY = 'thunderclap:squallwright:settings';

async function withText(page: Page, text: 'normal' | 'larger'): Promise<void> {
  await page.addInitScript(
    ([k, t]) => {
      localStorage.setItem(
        k,
        JSON.stringify({ v: 1, t: 1, d: { motion: 'auto', text: t, haptics: true } }),
      );
    },
    [KEY, text] as const,
  );
}

/** A Reedwater rain battle, deployed and past its calm turn. */
async function rainBattle(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=maps&map=reedbeds&hand=1`);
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

/** Every visible HUD element with its own words, by its class path: its computed font size. */
function hudSizes(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => {
    const out: Record<string, number> = {};
    const roots = document.querySelectorAll<HTMLElement>(
      '.tc-region[data-region="top"], .tc-region[data-region="captionLane"], .tc-region[data-region="bottom"], .sw-hud',
    );
    for (const root of roots) {
      for (const el of root.querySelectorAll<HTMLElement>('*')) {
        const own = [...el.childNodes].some(
          (n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '',
        );
        if (!own || el.getClientRects().length === 0) continue;
        const cls = [...el.classList].filter((c) => c.startsWith('sw-')).join('.');
        if (!cls) continue;
        const key = `${el.parentElement?.classList[0] ?? ''} > ${cls}`;
        const px = Number.parseFloat(getComputedStyle(el).fontSize);
        out[key] = Math.min(out[key] ?? Number.POSITIVE_INFINITY, px);
      }
    }
    return out;
  });
}

for (const [width, height] of [
  [390, 844],
  [844, 390],
] as const) {
  test.describe(`fix24a N4 larger text ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('no battle HUD label is smaller at Larger than at Normal', async ({ browser }) => {
      test.setTimeout(180_000);
      const sizes: Record<string, number>[] = [];
      for (const text of ['normal', 'larger'] as const) {
        const ctx = await browser.newContext({
          viewport: { width, height },
          hasTouch: true,
          isMobile: true,
        });
        const page = await ctx.newPage();
        await withText(page, text);
        await rainBattle(page);
        sizes.push(await hudSizes(page));
        await ctx.close();
      }
      const [normal, larger] = sizes as [Record<string, number>, Record<string, number>];
      const keys = Object.keys(normal).filter((k) => k in larger);
      expect(keys.length).toBeGreaterThan(5);
      const smaller = keys
        .filter((k) => larger[k]! < normal[k]! - 0.05)
        .map((k) => `${k}: ${normal[k]} -> ${larger[k]}`);
      expect(smaller).toEqual([]);
    });
  });
}
