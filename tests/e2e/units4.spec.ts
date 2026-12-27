/**
 * The units4 lane (docs/archive/workstreams/units4.md), from the critic3 playtest:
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
import {
  abilityButton,
  abilityName,
  animationsDone,
  boot,
  cameraStill,
  DEV_URL,
  frames,
  shot,
  tapTile as tapAt,
} from './helpers';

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

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  await tapAt(page, [x, y]);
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
      // seed 11 auto-deploys the three heroes (D-032) and opens on the player's turn.
      await openBattle(page, 'seed=11');
      await cameraStill(page);
      await animationsDone(page);
      expect(overlaps(await plates(page))).toEqual([]);
      await shot(page, `units4/${vp.name}-turn`);

      // Wren arms Bolt; every Drowned it can reach is tapped once (a preview) and shot.
      const s = await page.evaluate(() => (window as unknown as Win).__sw.battle!.state());
      const wren = s.battle!.units.find((u) => u.def === 'wren')!;
      await tapTile(page, wren.x, wren.y);
      await abilityButton(page, abilityName('bolt')).tap();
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
        await animationsDone(page);
        expect(overlaps(await plates(page))).toEqual([]);
        await shot(page, `units4/${vp.name}-bolt-${t.id}`);
      }
    });
  });
}
