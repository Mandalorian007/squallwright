/**
 * The readout lane (docs/workstreams/readout.md): the board fills the screen and every unit
 * wears its health.
 *
 *   - tile size at the phone viewports (printed for the log; landscape tiles are at least 44 px
 *     across), with the whole land inside the HUD's free space;
 *   - one plate of pips per unit, one pip per hit point, over that unit, taking no taps;
 *   - a previewed ability and the end-turn forecast mark exactly the pips the rules then remove
 *     (the board tells the truth: preview equals result).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/readout/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, DEV_URL, frames, shot } from './helpers';

interface Probe {
  state(): GameState;
  busy(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
  history(): unknown[];
  mismatches(): string[];
}
type Win = { __sw: { battle: Probe | null } };

function probe<T>(page: Page, fn: (p: Probe) => T): Promise<T> {
  return page.evaluate((src) => {
    const p = (window as unknown as Win).__sw.battle;
    if (!p) throw new Error('no battle');
    return new Function('p', `return (${src})(p)`)(p) as T;
  }, fn.toString());
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

async function openBattle(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

/** Where a tile is on screen once the camera has stopped moving. */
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

interface Plate {
  unit: string;
  hp: number;
  max: number;
  losing: number;
  kill: boolean;
  pips: string[];
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Every plate on show, as the page has it. */
function plates(page: Page): Promise<Plate[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.sw-hpl .sw-hp')]
      .filter((el) => !el.hidden)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          unit: el.dataset.unit ?? '',
          hp: Number(el.dataset.hp),
          max: Number(el.dataset.max),
          losing: Number(el.dataset.losing),
          kill: 'kill' in el.dataset,
          pips: [...el.querySelectorAll<HTMLElement>('i')]
            .filter((i) => !i.hidden)
            .map((i) => i.dataset.s ?? ''),
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          w: r.width,
          h: r.height,
        };
      }),
  );
}

const byUnit = (ps: Plate[]) => new Map(ps.map((p) => [p.unit, p]));

/** What the plates promise: each unit's health once the previewed action has resolved. */
function promised(ps: Plate[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of ps) if (!p.kill) out[p.unit] = p.hp - p.losing;
  return out;
}

const healthOf = (s: GameState, ids: string[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const u of s.battle!.units) if (ids.includes(u.id)) out[u.id] = u.hp;
  return out;
};

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390 },
  { name: '667x375', width: 667, height: 375 },
  { name: '932x430', width: 932, height: 430 },
  { name: '390x844', width: 390, height: 844 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`phone ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('the land fills the free space and every unit wears its pips', async ({ page }) => {
      await openBattle(page, 'situation=1');
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const p = (window as unknown as Win).__sw.battle!;
        const b = p.state().battle!;
        const a = p.screenOf(0, 0);
        const n = p.screenOf(1, 0);
        const tw = 2 * Math.abs(n.x - a.x);
        const th = 2 * Math.abs(n.y - a.y);
        const off: string[] = [];
        for (let y = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++) {
            const c = p.screenOf(x, y);
            if (c.x - tw / 2 < 0 || c.x + tw / 2 > innerWidth) off.push(`${x},${y}`);
            else if (c.y - th / 2 < 0 || c.y + th / 2 > innerHeight) off.push(`${x},${y}`);
          }
        return { tw, th, off, w: b.width, h: b.height };
      });
      console.log(
        `[readout] ${vp.name}: tile ${m.tw.toFixed(1)} x ${m.th.toFixed(1)} px ` +
          `(board ${m.w}x${m.h})`,
      );
      expect(m.off).toEqual([]);
      const landscape = vp.width > vp.height;
      // The situations are 6×6 boards; a tile on the 8×8 battle board is 6/8 of this. The 8×8
      // sizes are measured in the lane doc; here the floor is the same 44 px on the 8×8 scale.
      expect(m.tw * (m.w / 8)).toBeGreaterThanOrEqual(landscape ? 44 : 40);

      const s = await probe(page, (p) => p.state());
      const ps = byUnit(await plates(page));
      let shown = 0;
      for (const u of s.battle!.units) {
        const p = ps.get(u.id);
        // Refine2 (frame2, quiet plates): a small unit at full health, unpicked and untouched by
        // a preview, carries no plate. Every other unit wears its pips.
        const quiet = u.hp >= u.maxHp && u.size < 2 && u.maxHp < 5;
        if (quiet) {
          expect(p, `no plate for ${u.id} at full health`).toBeUndefined();
          continue;
        }
        shown++;
        expect(p, `a plate for ${u.id}`).toBeDefined();
        expect(p!.pips).toHaveLength(u.maxHp);
        expect(p!.pips.filter((x) => x === 'on')).toHaveLength(u.hp);
        expect(p!.losing).toBe(0);
        // Over its own unit: within the tile across, and above the tile's centre.
        const c = await tileAt(page, u.x + (u.size - 1) / 2, u.y + (u.size - 1) / 2);
        expect(Math.abs(p!.x - c.x)).toBeLessThan(m.tw / 2);
        expect(p!.y).toBeLessThan(c.y);
        // A plate never takes a tap: what is under its centre is not the health layer.
        const hit = await page.evaluate(
          ([x, y]) => document.elementFromPoint(x!, y!)?.closest('.sw-hpl') != null,
          [p!.x, p!.y],
        );
        expect(hit).toBe(false);
      }
      // Situation 1's beetles start wounded, so some plates always show.
      expect(shown).toBeGreaterThan(0);
      await shot(page, `readout/e2e-${vp.name}`);
    });
  });
}

test.describe('previews on the pips (844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a previewed bolt and the end-turn forecast mark the pips the rules then take', async ({
    page,
  }) => {
    await openBattle(page, 'situation=1');

    // Wren: select, choose Bolt, tap the beetle once: the preview is armed, nothing dispatched.
    await tapTile(page, 2, 0);
    await page.locator('button.sw-abtn', { hasText: 'Bolt' }).tap();
    await frames(page);
    await tapTile(page, 2, 3);
    expect((await probe(page, (p) => p.selection())).armed).not.toBeNull();
    expect(await probe(page, (p) => p.history().length)).toBe(0);
    await frames(page);

    let ps = await plates(page);
    const beetle = byUnit(ps).get('B')!;
    expect(beetle.kill).toBe(true);
    // Situation beetles start wounded, 2 of 3 HP: two pips the bolt takes, one already gone.
    expect(beetle.pips).toEqual(['lose', 'lose', 'off']);
    // Nobody else is touched by this bolt.
    for (const p of ps) if (p.unit !== 'B') expect(p.losing).toBe(0);
    await shot(page, 'readout/e2e-preview-kill');

    // Confirm: the result is what the pips said.
    let want = promised(ps);
    await tapTile(page, 2, 3);
    await idle(page);
    let s = await probe(page, (p) => p.state());
    expect(s.battle!.units.some((u) => u.id === 'B')).toBe(false);
    expect(healthOf(s, Object.keys(want))).toEqual(want);
    ps = await plates(page);
    expect(byUnit(ps).has('B')).toBe(false);
    for (const p of ps) expect(p.losing).toBe(0);

    // Osric and Hesper stand on the spawn tiles: each will take 1 when the turn ends.
    for (const [from, to] of [
      [
        [3, 2],
        [4, 1],
      ],
      [
        [0, 2],
        [1, 1],
      ],
    ] as const) {
      await tapTile(page, from[0], from[1]);
      // taps2: one tap moves.
      await tapTile(page, to[0], to[1]);
      await idle(page);
    }

    // The first tap on End turn shows the forecast; the pips say who pays.
    await page.locator('button.sw-end__btn').tap();
    await frames(page);
    await frames(page);
    ps = await plates(page);
    const m = byUnit(ps);
    expect(m.get('osric')!.pips).toEqual(['on', 'on', 'lose']);
    expect(m.get('hesper')!.pips).toEqual(['on', 'on', 'lose']);
    // Wren is at full health and the forecast spares her: a quiet plate, so none (refine2, frame2).
    expect(m.has('wren')).toBe(false);
    await shot(page, 'readout/e2e-preview-forecast');

    want = promised(ps);
    await page.locator('button.sw-end__btn').tap();
    await idle(page);
    s = await probe(page, (p) => p.state());
    expect(healthOf(s, Object.keys(want))).toEqual(want);
    ps = await plates(page);
    expect(byUnit(ps).get('osric')!.pips).toEqual(['on', 'on', 'off']);
    for (const p of ps) expect(p.losing).toBe(0);
    expect(await probe(page, (p) => p.mismatches())).toEqual([]);
  });
});
