/**
 * fix29b (panel23e-a, landscape):
 *
 *  1. Hint's move is a tile the hero can walk to: a tap on the hinted tile moves her there.
 *  2. A tap on a beetle's body (its shell, not only its feet) picks the beetle.
 *  3. The region map has a Back button (at least 44 px) that goes back to the title.
 *  4. The reward card keeps its unlock pips and the road in landscape, and they agree with the line.
 *  5. Spanish desktop: Hesper's card title wraps under her name instead of spilling.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to FIX29B_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, frames, pastCalm, screen, tapTile } from './helpers';
import { anyOf } from './keys-b';

type Rect = { x: number; y: number; w: number; h: number };
type Pick = { kind: 'unit'; unit: string } | { kind: 'tile'; x: number; y: number };
interface Probe {
  state(): GameState;
  legal(): Action[];
  busy(): boolean;
  skip(): void;
  hinted(): Action | null;
  bodyOf(unit: string): Rect | null;
  pickAt(x: number, y: number): Pick | null;
  dispatch(action: Action): unknown;
}
interface Win {
  __sw: { battle: Probe | null };
}

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.FIX29B_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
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

async function pastTutorial(page: Page): Promise<void> {
  await boot(page, DEV_URL);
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
}

async function sluice(page: Page): Promise<void> {
  await pastTutorial(page);
  await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=291`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  const note = page.locator('.sw-read[data-help]');
  const body = page.locator('.sw-read[data-help] .sw-read__body');
  if ((await body.textContent()) === copy('cues.boardNote')) await note.click();
  await frames(page);
}

test('landscape: a tap on the hinted tile walks the hero there', async ({ page }) => {
  test.setTimeout(120_000);
  await sluice(page);
  await page.locator('.sw-ctl__hint').tap();
  await frames(page);
  const hinted = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
  expect(hinted?.type).toBe('move');
  const move = hinted as Extract<Action, { type: 'move' }>;
  const legal = await page.evaluate(() => (window as unknown as Win).__sw.battle!.legal());
  expect(
    legal.some(
      (a) => a.type === 'move' && a.unit === move.unit && a.x === move.x && a.y === move.y,
    ),
  ).toBe(true);
  await snap(page, '01-hint-844x390');
  await tapTile(page, [move.x, move.y]);
  await idle(page);
  const at = await page.evaluate((id) => {
    const u = (window as unknown as Win).__sw
      .battle!.state()
      .battle!.units.find((x) => x.id === id)!;
    return { x: u.x, y: u.y };
  }, move.unit);
  expect(at).toEqual({ x: move.x, y: move.y });
  await snap(page, '02-hint-walked-844x390');
});

test('landscape: a tap on a beetle’s shell picks the beetle', async ({ page }) => {
  test.setTimeout(120_000);
  await sluice(page);
  const ids = await page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.state()
      .battle!.units.filter((u) => u.side === 'drowned' && u.hp > 0)
      .map((u) => u.id),
  );
  expect(ids.length).toBeGreaterThan(0);
  for (const id of ids) {
    const r = await page.evaluate((u) => (window as unknown as Win).__sw.battle!.bodyOf(u), id);
    expect(r).not.toBeNull();
    const b = r!;
    // The shell's middle, its upper part and both flanks: each picks the beetle.
    const points = [
      [b.x + b.w / 2, b.y + b.h * 0.5],
      [b.x + b.w / 2, b.y + b.h * 0.3],
      [b.x + b.w * 0.2, b.y + b.h * 0.6],
      [b.x + b.w * 0.8, b.y + b.h * 0.6],
    ] as const;
    for (const [x, y] of points) {
      const p = await page.evaluate(
        ([px, py]) => (window as unknown as Win).__sw.battle!.pickAt(px, py),
        [x, y] as const,
      );
      expect(p, `${id} at ${Math.round(x)},${Math.round(y)}`).toMatchObject({
        kind: 'unit',
        unit: id,
      });
    }
  }
});

test('landscape: the region map has a Back button to the title', async ({ page }) => {
  test.setTimeout(120_000);
  await pastTutorial(page);
  await boot(page, DEV_URL);
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'run')).toBeAttached();
  const back = page.getByTestId('run-region-back');
  await expect(back).toBeVisible();
  await expect(back).toHaveText(copy('flow.region.back'));
  const box = await back.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.y + box!.height).toBeLessThanOrEqual(390);
  await snap(page, '03-region-back-844x390');
  await back.tap();
  await expect(screen(page, 'title')).toBeAttached({ timeout: 10_000 });
});

test('landscape: the reward shows the unlock pips and the road, and the line agrees', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await pastTutorial(page);
  await boot(page, DEV_URL);
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'run')).toBeAttached();
  await page.getByTestId('run-region-reedwater').click();
  await page.getByTestId('run-set-out').click();
  await expect(screen(page, 'battle')).toBeAttached();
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
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const s = b.state().battle!;
    s.units = s.units.filter((u) => u.side !== 'drowned');
    s.spawns = [];
    s.spawnSchedule = s.spawnSchedule.map(() => 0);
    delete (s as { spawnCycle?: unknown }).spawnCycle;
    const move = b.legal().find((a) => a.type === 'move');
    if (move) b.dispatch(move);
  });
  await expect(page.locator('.sw-ribbon[data-tone="win"]')).toBeVisible({ timeout: 15_000 });
  await snap(page, '04-win-844x390');
  const go = page.locator('.sw-panel').getByRole('button', {
    name: anyOf(
      copyPattern('words.go.continue', {}, { anchor: true }),
      copyPattern('words.go.seeRun', {}, { anchor: true }),
    ),
  });
  await expect(go.or(screen(page, 'run'))).toBeAttached({ timeout: 20_000 });
  if (await go.isVisible()) await go.click();
  await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });

  const line = page.getByTestId('run-unlock-next');
  // polish31 reworded the line to "{n} ★ to unlock {name}": n is the stars still to earn, which
  // is the pips not yet lit.
  await expect(line).toHaveText(copyPattern('flow.reward.unlockNext', {}, { anchor: true }));
  const m = /(\d+)/.exec((await line.textContent()) ?? '');
  expect(m).not.toBeNull();
  const meter = page.getByTestId('run-unlock-pips');
  await expect(meter).toBeVisible();
  const pips = await meter.locator('.sw-run__upip').count();
  const lit = await meter.locator('.sw-run__upip[data-on]').count();
  expect(pips).toBeGreaterThan(0);
  expect(pips - lit).toBe(Number(m![1]));
  const road = page.getByTestId('run-road');
  await expect(road).toBeVisible();
  const box = await road.boundingBox();
  const btn = await page.getByTestId('run-continue').boundingBox();
  expect(box && btn && box.y + box.height <= btn.y + 1).toBe(true);
  expect(btn!.y + btn!.height).toBeLessThanOrEqual(390);
  await snap(page, '05-reward-844x390');
});

test.describe('es, desktop 1280x800', () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  test('Hesper’s card keeps "Guardiana de la escarcha" inside it', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=291&lang=es`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await idle(page);
    const card = page.locator('.sw-wcard[data-wright="hesper"]');
    await expect(card).toBeVisible();
    const fits = await card.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits).toBe(true);
    expect(
      await page.evaluate(() =>
        (window as unknown as { __swOverflows(): unknown[] }).__swOverflows(),
      ),
    ).toEqual([]);
    await snap(page, '06-es-desktop-1280x800');
  });
});
