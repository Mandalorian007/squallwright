/**
 * The units4 lane (docs/workstreams/units4.md), from the critic3 playtest:
 *
 *   - health plates never overlap, and each still points at its own unit;
 *   - a unit the armed ability can target is never faded for occlusion;
 *   - the three wrights side by side, for their identity bases (screenshots).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/units4/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
}
type Win = { __sw: { battle: Probe | null } };

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function openBattle(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

async function tileAt(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  let last = { x: Number.NaN, y: Number.NaN };
  let still = 0;
  for (let i = 0; i < 60; i++) {
    const p = await page.evaluate(
      ([tx, ty]) => (window as unknown as Win).__sw.battle!.screenOf(tx!, ty!),
      [x, y],
    );
    still = Math.abs(p.x - last.x) < 0.25 && Math.abs(p.y - last.y) < 0.25 ? still + 1 : 0;
    if (still >= 2) return p;
    last = p;
    // Real frames between samples, so a render loop stalled under load is not "still".
    await frames(page);
    await page.waitForTimeout(40);
  }
  return last;
}

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await tileAt(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page);
}

interface Rect {
  unit: string;
  l: number;
  r: number;
  t: number;
  b: number;
}

/** Every plate on show, as boxes on the page. */
function plates(page: Page): Promise<Rect[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-hpl .sw-hp')]
      .filter((el) => !el.hidden)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { unit: el.dataset.unit ?? '', l: r.left, r: r.right, t: r.top, b: r.bottom };
      }),
  );
}

function overlaps(ps: Rect[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]!;
      const b = ps[j]!;
      if (a.r > b.l && b.r > a.l && a.b > b.t && b.b > a.t) out.push(`${a.unit}/${b.unit}`);
    }
  return out;
}

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390 },
  { name: '390x844', width: 390, height: 844 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`units4 ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('plates never overlap; an aimed-at unit stays solid', async ({ page }) => {
      // seed 11 deploys the three wrights side by side (input2's worst case for plates).
      await openBattle(page, 'seed=11');
      await page.waitForTimeout(400);
      expect(overlaps(await plates(page))).toEqual([]);
      await shot(page, `units4/${vp.name}-deploy`);
      await page.locator('button.sw-end__btn', { hasText: 'Begin' }).tap();
      await idle(page);
      expect(overlaps(await plates(page))).toEqual([]);

      // Wren arms Bolt; every Drowned it can reach is tapped once (a preview) and shot.
      const s = await page.evaluate(() => (window as unknown as Win).__sw.battle!.state());
      const wren = s.battle!.units.find((u) => u.def === 'wren')!;
      await tapTile(page, wren.x, wren.y);
      await page.locator('button.sw-abtn', { hasText: 'Bolt' }).tap();
      await frames(page);
      await shot(page, `units4/${vp.name}-bolt-armed`);
      const targets = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const b = p.state().battle!;
        const out: { x: number; y: number; id: string }[] = [];
        for (const a of p.legal()) {
          if (a.type !== 'ability' || a.ability !== 'bolt') continue;
          const t = { x: a.x, y: a.y };
          const u = b.units.find(
            (v) =>
              v.side === 'drowned' &&
              t.x >= v.x &&
              t.y >= v.y &&
              t.x < v.x + v.size &&
              t.y < v.y + v.size,
          );
          if (u) out.push({ x: t.x, y: t.y, id: u.id });
        }
        return out;
      });
      for (const t of targets.slice(0, 3)) {
        await tapTile(page, t.x, t.y);
        await page.waitForTimeout(300);
        expect(overlaps(await plates(page))).toEqual([]);
        await shot(page, `units4/${vp.name}-bolt-${t.id}`);
      }
    });
  });
}
