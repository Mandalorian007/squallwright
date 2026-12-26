/**
 * The battle scene end to end (docs/archive/workstreams/battle.md): situation 1's best line played by
 * taps on a landscape phone, undo, an exact resume after a reload, the title's Continue, a bot
 * battle to its end, the same line by mouse on a desktop, and screenshots at the four D-012
 * viewports. Every test also checks the dev event shadow found no mismatch.
 *
 * Timings (wall clock, playback per turn, input latency) are printed for the workstream log.
 * Screenshots (git-ignored) go to docs/design/screens/local/battle/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { abilityButton, boot, DEV_URL, frames, pastCalm, shot } from './helpers';

/** The parts of scenes/battle.ts `BattleProbe` the specs use (that module pulls in Vite types). */
interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  paused(): boolean;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  screenOf(x: number, y: number): { x: number; y: number };
  latency(): { handler: number[]; frame: number[]; interval: number[] };
  history(): { action: Action; events: number; seconds: number }[];
  mismatches(): string[];
  zoom(): number;
}
type Win = { __sw: { battle: Probe | null } };

const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

/** Evaluate against the live battle probe. */
function probe<T>(page: Page, fn: (p: Probe) => T): Promise<T> {
  return page.evaluate((src) => {
    const p = (window as unknown as Win).__sw.battle;
    if (!p) throw new Error('no battle');
    return new Function('p', `return (${src})(p)`)(p) as T;
  }, fn.toString());
}

async function openBattle(page: Page, query: string): Promise<void> {
  await boot(page, `${DEV_URL}?scene=battle&${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
}

/** Wait until no events are playing. */
async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Win).__sw.battle?.busy());
  await frames(page);
}

/** Where a tile is on screen once the camera has stopped moving. */
async function tileAt(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  // Three reads in a row within a quarter pixel: the camera's ease has finished.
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

/** The HUD's buttons (src/ui) by what they say. */
const HUD = {
  'ability-bolt': (page: Page) => abilityButton(page, 'Bolt'),
  'end-turn': (page: Page) => page.locator('button.sw-end__btn'),
  undo: (page: Page) => page.getByRole('button', { name: 'Undo move' }),
  pause: (page: Page) => page.getByRole('button', { name: 'Pause' }),
  continue: (page: Page) =>
    page.locator('.sw-panel').getByRole('button', { name: /^(Continue|See the run)$/ }),
} as const;

async function tapButton(page: Page, id: keyof typeof HUD): Promise<void> {
  await HUD[id](page).tap();
  await frames(page);
}

const state = (page: Page) => probe(page, (p) => p.state());
const units = (s: GameState) =>
  s
    .battle!.units.map((u) => `${u.id}@${u.x},${u.y}:${u.hp}`)
    .sort()
    .join(' ');

async function noMismatches(page: Page): Promise<void> {
  expect(await probe(page, (p) => p.mismatches())).toEqual([]);
}

/** Situation 1's best line by touch: bolt the beetle, step onto both spawns, end the turn. */
async function playSituation1ByTouch(page: Page): Promise<void> {
  // Wren: select, choose Bolt, tap the beetle twice (preview, then confirm).
  await tapTile(page, 2, 0);
  expect((await probe(page, (p) => p.selection())).unit).toBe('wren');
  await tapButton(page, 'ability-bolt');
  await tapTile(page, 2, 3);
  expect((await probe(page, (p) => p.selection())).armed).not.toBeNull();
  expect(await probe(page, (p) => p.history().length)).toBe(0);
  await tapTile(page, 2, 3);
  await idle(page);
  // Osric and Hesper onto the spawn tiles.
  for (const [unit, from, to] of [
    ['osric', [3, 2], [4, 1]],
    ['hesper', [0, 2], [1, 1]],
  ] as const) {
    await tapTile(page, from[0], from[1]);
    expect((await probe(page, (p) => p.selection())).unit).toBe(unit);
    // taps2: a move commits on one tap.
    await tapTile(page, to[0], to[1]);
    await idle(page);
  }
  // End turn takes two taps.
  await tapButton(page, 'end-turn');
  expect(await probe(page, (p) => p.history().length)).toBe(3);
  await tapButton(page, 'end-turn');
  await idle(page);
}

test.describe('phone, touch (844×390)', () => {
  test.use(PHONE);

  test("situation 1's best line, by taps", async ({ page }) => {
    await openBattle(page, 'situation=1');
    const t0 = Date.now();
    await playSituation1ByTouch(page);
    const wall = (Date.now() - t0) / 1000;

    const hist = await probe(page, (p) => p.history());
    const want: Action[] = [
      { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 3 } as Action,
      { type: 'move', unit: 'osric', x: 4, y: 1 },
      { type: 'move', unit: 'hesper', x: 1, y: 1 },
      { type: 'endTurn' },
    ];
    expect(hist.map((h) => h.action.type)).toEqual(want.map((a) => a.type));
    const b = (await state(page)).battle!;
    expect(b.stats.kills).toBe(1);
    expect(b.stats.wrightDamage).toBe(2);
    expect(b.glass).toBe(b.glassMax);
    expect(b.units.some((u) => u.id === 'B')).toBe(false);
    await noMismatches(page);

    const lat = await probe(page, (p) => p.latency());
    const med = (xs: number[]) => [...xs].sort((a, c) => a - c)[Math.floor(xs.length / 2)] ?? 0;
    console.log(
      `[battle] situation 1 by touch: ${wall.toFixed(1)} s wall; playback per action ${hist
        .map((h) => `${h.action.type} ${h.seconds.toFixed(2)}s`)
        .join(', ')}; latency handler median ${med(lat.handler).toFixed(2)} ms max ${Math.max(
        ...lat.handler,
      ).toFixed(2)} ms, to frame median ${med(lat.frame).toFixed(1)} ms max ${Math.max(
        ...lat.frame,
      ).toFixed(1)} ms (n=${lat.frame.length})`,
    );
    // The highlight is in the very next rendered frame: tap-to-render is under one frame interval.
    // D-025: judge it against the frames this page drew while the taps landed (the scene pairs
    // each sample with its render-to-render interval), never wall time measured afterwards: a
    // machine under load (other lanes' e2e, a build) stretches both alike. 60 fps is the floor.
    const frameMs = Math.max(1000 / 60, med(lat.interval));
    console.log(
      `[battle] frame interval while tapping median ${med(lat.interval).toFixed(1)} ms ` +
        `max ${Math.max(...lat.interval).toFixed(1)} ms`,
    );
    expect(lat.interval.length).toBe(lat.frame.length);
    expect(med(lat.frame)).toBeLessThan(frameMs * 1.5 + 2);
    // Each sample landed in the frame after its tap: never longer than that frame itself.
    lat.frame.forEach((ms, i) => {
      if (lat.interval[i]! > 0) expect(ms).toBeLessThanOrEqual(lat.interval[i]! + 1);
    });
  });

  test('a drag pans and a pinch zooms, and neither is a tap', async ({ page }) => {
    await openBattle(page, 'situation=1');
    // Pointer events on the canvas, as a phone sends them (touch, two ids for the pinch).
    const send = (type: string, id: number, x: number, y: number) =>
      page.evaluate(
        ([t, i, px, py]) => {
          const c = document.querySelector('canvas')!;
          const r = c.getBoundingClientRect();
          c.dispatchEvent(
            new PointerEvent(t as string, {
              pointerId: i as number,
              pointerType: 'touch',
              isPrimary: i === 1,
              clientX: r.left + (px as number),
              clientY: r.top + (py as number),
              buttons: t === 'pointerup' ? 0 : 1,
              bubbles: true,
              cancelable: true,
            }),
          );
        },
        [type, id, x, y] as const,
      );
    const z0 = await probe(page, (p) => p.zoom());
    await send('pointerdown', 1, 380, 200);
    await send('pointerdown', 2, 460, 200);
    for (let i = 1; i <= 6; i++) {
      await send('pointermove', 1, 380 - i * 10, 200);
      await send('pointermove', 2, 460 + i * 10, 200);
    }
    await send('pointerup', 2, 520, 200);
    await send('pointerup', 1, 320, 200);
    await frames(page);
    expect(await probe(page, (p) => p.zoom())).toBeGreaterThan(z0);

    const before = await tileAt(page, 2, 0);
    await send('pointerdown', 1, 400, 200);
    for (let i = 1; i <= 6; i++) await send('pointermove', 1, 400 + i * 10, 200);
    await send('pointerup', 1, 460, 200);
    const after = await tileAt(page, 2, 0);
    expect(Math.abs(after.x - before.x)).toBeGreaterThan(20);
    expect((await probe(page, (p) => p.selection())).unit).toBeNull();
    expect(await probe(page, (p) => p.history().length)).toBe(0);
  });

  test('undo puts a moved wright back exactly', async ({ page }) => {
    await openBattle(page, 'situation=1');
    const before = units(await state(page));
    await tapTile(page, 3, 2);
    // taps2: one tap moves.
    await tapTile(page, 4, 1);
    await idle(page);
    expect(units(await state(page))).not.toBe(before);
    await tapButton(page, 'undo');
    await idle(page);
    expect(units(await state(page))).toBe(before);
    expect(
      (await probe(page, (p) => p.legal())).some((a) => a.type === 'move' && a.unit === 'osric'),
    ).toBe(true);
    await noMismatches(page);
  });

  test('undo takes back an ability too (D-032 step undo)', async ({ page }) => {
    await openBattle(page, 'situation=1');
    const before = units(await state(page));
    await tapTile(page, 2, 0);
    await tapButton(page, 'ability-bolt');
    await tapTile(page, 2, 3);
    await tapTile(page, 2, 3);
    await idle(page);
    // The bolt killed the beetle.
    expect((await state(page)).battle!.units.some((u) => u.id === 'B')).toBe(false);
    await expect(HUD.undo(page)).toBeEnabled();
    await tapButton(page, 'undo');
    await idle(page);
    expect(units(await state(page))).toBe(before);
    expect(
      (await probe(page, (p) => p.legal())).some((a) => a.type === 'ability' && a.unit === 'wren'),
    ).toBe(true);
    await noMismatches(page);
  });

  test('a battle resumes exactly after a reload, and the title offers Continue', async ({
    page,
  }) => {
    await boot(page, DEV_URL);
    await page.evaluate(() => localStorage.clear());
    await openBattle(page, 'seed=11');
    // D-032: no deploy phase. The heroes stand ready and the turn is the player's; one move.
    expect((await state(page)).battle?.phase).toBe('player');
    await expect(page.locator('button.sw-end__btn', { hasText: 'Begin' })).toHaveCount(0);
    await shot(page, 'battle/phone-844x390-start');
    const move = (await probe(page, (p) => p.legal())).find((a) => a.type === 'move')!;
    await probe(page, (p) => p.legal()); // warm
    await page.evaluate((a) => (window as unknown as Win).__sw.battle!.dispatch(a), move);
    await idle(page);
    const saved = JSON.stringify(await state(page));

    await openBattle(page, 'seed=11');
    expect(JSON.stringify(await state(page))).toBe(saved);

    await boot(page, DEV_URL);
    const cont = page.getByTestId('continue');
    await expect(cont).toBeVisible();
    await expect(cont).toHaveText(/Continue · The Reedwater, battle 1 of \d/);
    await cont.tap();
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    expect(JSON.stringify(await state(page))).toBe(saved);
    await page.evaluate(() => localStorage.clear());
  });

  test('a bot battle plays to its end', async ({ page }) => {
    test.setTimeout(240_000);
    await openBattle(page, 'seed=5&bot=1');
    const t0 = Date.now();
    await page.waitForFunction(
      () => {
        const ph = (window as unknown as Win).__sw.battle?.state().battle?.phase;
        return ph === 'won' || ph === 'lost';
      },
      undefined,
      { timeout: 220_000, polling: 250 },
    );
    const wall = (Date.now() - t0) / 1000;
    await idle(page);
    const end = await state(page);
    const b = end.battle!;
    // A won run battle has one win screen, the run's reward (osric9): no result panel first.
    if (end.run?.stage === 'reward') {
      await expect(page.locator('.sw-result')).toHaveCount(0);
      await expect(page.locator('.sw-banner[data-step="won"]')).toBeVisible();
    } else {
      await expect(HUD.continue(page)).toBeVisible();
    }
    const hist = await probe(page, (p) => p.history());
    const turns = hist.filter((h) => h.action.type === 'endTurn');
    console.log(
      `[battle] bot battle seed 5 on ${b.mapId}: ${b.phase} in ${wall.toFixed(1)} s wall, ${
        hist.length
      } actions, ${turns.length} turns; Drowned-turn playback ${turns
        .map((h) => h.seconds.toFixed(2))
        .join(', ')} s`,
    );
    await noMismatches(page);
    await shot(page, 'battle/phone-844x390-result');
  });
});

test.describe('desktop, mouse (1280×720)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("situation 1's best line, by clicks", async ({ page }) => {
    await openBattle(page, 'situation=1');
    const click = async (x: number, y: number) => {
      const p = await tileAt(page, x, y);
      await page.mouse.move(p.x, p.y);
      await frames(page);
      await page.mouse.click(p.x, p.y);
      await frames(page);
    };
    await click(2, 0);
    await HUD['ability-bolt'](page).click();
    await click(2, 3);
    await idle(page);
    await click(3, 2);
    await click(4, 1);
    await idle(page);
    await click(0, 2);
    await click(1, 1);
    await idle(page);
    // A mouse click ends at once when the hovered forecast is safe; otherwise it confirms.
    await HUD['end-turn'](page).hover();
    await HUD['end-turn'](page).click();
    await frames(page);
    if ((await probe(page, (q) => q.history().length)) === 3) await HUD['end-turn'](page).click();
    await idle(page);
    const b = (await state(page)).battle!;
    expect(b.stats.kills).toBe(1);
    expect(b.stats.wrightDamage).toBe(2);
    await noMismatches(page);
  });

  test('Escape steps back, then pauses; Resume closes the pause', async ({ page }) => {
    await openBattle(page, 'situation=1');
    const p = await tileAt(page, 2, 0);
    await page.mouse.click(p.x, p.y);
    await frames(page);
    expect((await probe(page, (q) => q.selection())).unit).toBe('wren');
    await page.keyboard.press('Escape');
    await frames(page);
    expect((await probe(page, (q) => q.selection())).unit).toBeNull();
    await page.keyboard.press('Escape');
    await frames(page);
    expect(await probe(page, (q) => q.paused())).toBe(true);
    await page.getByRole('button', { name: 'Resume' }).click();
    await frames(page);
    expect(await probe(page, (q) => q.paused())).toBe(false);
  });

  test('Escape still steps back and pauses after a HUD button is clicked', async ({ page }) => {
    await openBattle(page, 'situation=1');
    const p = await tileAt(page, 2, 0);
    await page.mouse.click(p.x, p.y);
    await frames(page);
    // The click leaves focus on the HUD's Bolt button; Escape must still reach the battle.
    await HUD['ability-bolt'](page).click();
    await frames(page);
    expect(await page.evaluate(() => document.activeElement?.textContent)).toContain('Bolt');
    expect((await probe(page, (q) => q.selection())).ability).toBe('bolt');
    await page.keyboard.press('Escape');
    await frames(page);
    expect((await probe(page, (q) => q.selection())).ability).toBeNull();
    await page.keyboard.press('Escape');
    await frames(page);
    expect((await probe(page, (q) => q.selection())).unit).toBeNull();
    await page.keyboard.press('Escape');
    await frames(page);
    expect(await probe(page, (q) => q.paused())).toBe(true);
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    // And Escape closes the pause again.
    await page.keyboard.press('Escape');
    await frames(page);
    expect(await probe(page, (q) => q.paused())).toBe(false);
    await expect(page.getByRole('button', { name: 'Resume' })).toBeHidden();
  });
});

for (const [w, h, touch] of [
  [844, 390, true],
  [667, 375, true],
  [390, 844, true],
  [1280, 720, false],
] as const) {
  test.describe(`screens ${w}×${h}`, () => {
    test.use(
      touch
        ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }
        : { viewport: { width: w, height: h } },
    );

    test('a run battle opens straight into the player turn', async ({ page }) => {
      await openBattle(page, 'seed=11');
      // D-032: auto-deploy, no Begin: End turn is there and the board is the player's.
      expect((await state(page)).battle?.phase).toBe('player');
      await expect(page.locator('button.sw-end__btn', { hasText: 'Begin' })).toHaveCount(0);
      await expect(HUD['end-turn'](page)).toBeEnabled();
      await shot(page, `battle/${w}x${h}-start-run`);
    });

    test('selection, an armed bolt, and pause', async ({ page }) => {
      await openBattle(page, 'situation=1');
      await shot(page, `battle/${w}x${h}-start`);
      const tap = async (x: number, y: number) => {
        const p = await tileAt(page, x, y);
        if (touch) await page.touchscreen.tap(p.x, p.y);
        else await page.mouse.click(p.x, p.y);
        await frames(page);
      };
      await tap(2, 0);
      if (touch) await HUD['ability-bolt'](page).tap();
      else await HUD['ability-bolt'](page).click();
      const b = await tileAt(page, 2, 3);
      if (touch) await page.touchscreen.tap(b.x, b.y);
      else await page.mouse.move(b.x, b.y);
      await frames(page);
      await shot(page, `battle/${w}x${h}-bolt-preview`);
      // Escape steps back through the selection, then opens the HUD's pause panel.
      for (let i = 0; i < 5 && !(await probe(page, (q) => q.paused())); i++) {
        await page.keyboard.press('Escape');
        await frames(page);
      }
      expect(await probe(page, (q) => q.paused())).toBe(true);
      await shot(page, `battle/${w}x${h}-pause`);
    });
  });
}

// ---- the Millrace tutorial (integrate lane, D-014, D-023) --------------------------------------

// A run's first battle teaches whatever map the Reedwater drew (PD-RW1); seed 13 draws Millrace.
test.describe('the tutorial on a fresh Millrace (844×390)', () => {
  test.use(PHONE);

  const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

  test('the first cue shows at the start, and the next follows a pick', async ({ page }) => {
    await openBattle(page, 'seed=13');
    expect((await state(page)).battle?.mapId).toBe('millrace');
    // D-032: no deploy. onboard13 (audit #15): the battle opens on the red-badge line, read before
    // the first action, with no intro card over it.
    expect((await state(page)).battle?.phase).toBe('player');
    // calm16 (R-10.1b): turn 1 is the calm set-up turn: one short line, no tutorial cue yet.
    await expect(help(page)).toHaveText('They rise next turn. Get ready.');
    await pastCalm(page);
    await expect(help(page)).toHaveText(/^Red marks show where the Drowned hit next/);
    await expect(page.getByTestId('intro-card')).toHaveCount(0);
    await shot(page, 'integrate/tutorial-844x390-start');
    // Pick a hero (a tap on a hero also closes the note): the move cue follows.
    const wren = (await state(page)).battle!.units.find((u) => u.id === 'wren')!;
    await tapTile(page, wren.x, wren.y);
    // integrate12: the cue may name the marked Drowned too ("Wren: tap a lit tile to move, or …").
    await expect(help(page)).toHaveText(/tap a lit tile to move|Move: tap a lit tile/i);
    // taps2: one tap on a lit tile moves her, and the ability cue follows the move.
    const step = (await probe(page, (p) => p.legal())).find(
      (a) => a.type === 'move' && a.unit === 'wren',
    ) as { x: number; y: number } | undefined;
    expect(step).toBeDefined();
    await tapTile(page, step!.x, step!.y);
    await idle(page);
    expect((await probe(page, (p) => p.history())).at(-1)?.action).toMatchObject({
      type: 'move',
      unit: 'wren',
    });
    // refine2 #2 (hint2): Wren can't move again, so her Bolt is picked for her, and its
    // straight-line aim line beats the tutorial's general ability cue.
    await expect(help(page)).toHaveText(/Wren's Bolt: 1-4 tiles straight/);
    await shot(page, 'integrate/tutorial-844x390-after-move');
    // Aim, preview on the first tap of a target, cast on the second: the ability cue goes.
    const casts = (await probe(page, (p) => p.legal())).filter(
      (a) => a.type === 'ability' && a.unit === 'wren',
    ) as { ability: string; x: number; y: number }[];
    let cast = casts[0];
    if (cast) {
      const sel = await probe(page, (p) => p.selection());
      if (sel.ability !== cast.ability) await tapButton(page, 'ability-bolt');
      // Polish5 (overlay5): a cast that would do nothing is refused, so aim at one that hits.
      for (const c of casts) {
        cast = c;
        await tapTile(page, c.x, c.y);
        if ((await page.locator('.sw-abil__confirm[data-none]').count()) === 0) break;
      }
      expect((await probe(page, (p) => p.selection())).armed).toMatchObject({ type: 'ability' });
      await tapTile(page, cast.x, cast.y);
      await idle(page);
      expect((await probe(page, (p) => p.history())).at(-1)?.action).toMatchObject({
        type: 'ability',
        unit: 'wren',
      });
      await expect(help(page)).not.toHaveText(/then tap again to do it/);
      await shot(page, 'integrate/tutorial-844x390-after-cast');
    }
    await noMismatches(page);
  });

  test('a bot battle and a situation get no tutorial', async ({ page }) => {
    await openBattle(page, 'situation=1');
    // Only the prompt for what to tap next (input2), never a tutorial line.
    await expect(help(page)).toHaveText(/a hero to pick them/);
    await openBattle(page, 'seed=7&bot=1');
    await frames(page);
    await expect(page.locator('.sw-read__body')).not.toHaveText(
      /Red marks show|Undo reverses it|or Hint if stuck/,
    );
  });
});
