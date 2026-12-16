/**
 * The command flow by touch on a landscape phone (docs/workstreams/input2.md): select, move,
 * undo, ability, commit and end the turn, each the way a first-time player would try it.
 *
 * It also holds critic2's two blocking input bugs shut:
 *   C1: a tap aimed at a lit tile behind a tall wright must reach the tile, not the wright;
 *   C2: tapping the ability that is already aimed must keep it aimed.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/input2/.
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
  history(): { action: Action; events: number; seconds: number }[];
  mismatches(): string[];
}
type Win = { __sw: { battle: Probe | null } };

const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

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
    await page.waitForTimeout(60);
  }
  return last;
}

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await tileAt(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page);
}

const selection = (page: Page) => probe(page, (p) => p.selection());
const history = (page: Page) => probe(page, (p) => p.history().map((h) => h.action));
const unit = async (page: Page, id: string) => {
  const s = await probe(page, (p) => p.state());
  return s.battle!.units.find((u) => u.id === id)!;
};

const ability = (page: Page, name: string) => page.locator('button.sw-abtn', { hasText: name });
const card = (page: Page, name: string) => page.locator('.sw-wcard', { hasText: name });
const move = (page: Page) => page.locator('button.sw-abil__move');
const confirm = (page: Page) => page.locator('button.sw-abil__confirm');
const cancel = (page: Page) => page.locator('button.sw-abil__cancel');
const endTurn = (page: Page) => page.locator('button.sw-end__btn');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo move' });
const helpLine = (page: Page) => page.locator('.sw-read');

async function tap(page: Page, target: ReturnType<typeof ability>): Promise<void> {
  await target.tap();
  await frames(page);
}

/** Every button the flow needs is a thumb-sized target (CLAUDE.md: 44 px minimum). */
async function expectThumbSized(target: ReturnType<typeof ability>): Promise<void> {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  expect(Math.round(box!.width)).toBeGreaterThanOrEqual(44);
  expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
}

test.describe('the command flow, by touch (844×390)', () => {
  test.use(PHONE);

  test('select, move, undo, aim, commit and end the turn', async ({ page }) => {
    await openBattle(page, 'situation=1');
    await shot(page, 'input2/01-idle');
    // Nobody has acted: End turn is not the loud button yet.
    await expect(endTurn(page)).not.toHaveClass(/sw-hb--primary/);
    // The prompt always says what to tap next.
    await expect(helpLine(page)).toContainText('a wright to pick them');

    // Select: one tap. The command line says both things the wright can do (critic2 C3).
    await tapTile(page, 3, 2);
    expect((await selection(page)).unit).toBe('osric');
    await expect(helpLine(page)).toContainText('to move, or');
    await expect(helpLine(page)).toContainText('to act from here');
    await expect(page.locator('.sw-abil__who')).toHaveText('Osric: move or act');
    // The choices are labelled buttons: Move (chosen to start with) and the abilities. Cancel
    // is there from the first tap.
    await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
    await expectThumbSized(move(page));
    await expect(cancel(page)).toBeVisible();
    await shot(page, 'input2/02-selected');

    // Move: the first tap previews and puts up a Confirm button; nothing has happened yet.
    await tapTile(page, 4, 1);
    expect((await selection(page)).armed).toMatchObject({ type: 'move', unit: 'osric' });
    expect(await history(page)).toEqual([]);
    await expect(confirm(page)).toBeVisible();
    await expectThumbSized(confirm(page));
    await expectThumbSized(cancel(page));
    await shot(page, 'input2/03-move-waiting');

    // Cancel drops the waiting move and keeps the wright.
    await tap(page, cancel(page));
    expect(await selection(page)).toMatchObject({ unit: 'osric', armed: null });
    await expect(confirm(page)).toBeHidden();

    // Commit with the button.
    await tapTile(page, 4, 1);
    await tap(page, confirm(page));
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 4, y: 1 });
    expect((await selection(page)).unit).toBe('osric');

    // Undo says whose move it takes back, and takes it back.
    await expect(undo(page)).toBeEnabled();
    await expect(undo(page)).toContainText('Osric');
    await tap(page, undo(page));
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 3, y: 2, moved: false });

    // Commit with a second tap on the same tile (Osric is still the one chosen).
    expect((await selection(page)).unit).toBe('osric');
    await tapTile(page, 4, 1);
    await tapTile(page, 4, 1);
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 4, y: 1 });

    // Ability: pick the wright from her card, aim, preview, commit.
    await tap(page, card(page, 'Wren'));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });
    await expectThumbSized(ability(page, 'Bolt'));
    await tap(page, ability(page, 'Bolt'));
    expect((await selection(page)).ability).toBe('bolt');
    await expect(ability(page, 'Bolt')).toHaveAttribute('data-aiming', '');
    await expect(ability(page, 'Bolt')).toContainText('Aiming');
    await expect(helpLine(page)).toContainText('Aiming Bolt');
    await shot(page, 'input2/04-aiming');
    // Move takes her back to the lit tiles; Bolt aims again.
    await tap(page, move(page));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });
    await tap(page, ability(page, 'Bolt'));
    await tapTile(page, 2, 3);
    expect((await selection(page)).armed).toMatchObject({ type: 'ability', ability: 'bolt' });
    await expect(confirm(page)).toHaveAttribute('aria-label', 'Confirm Bolt');
    await shot(page, 'input2/05-target-waiting');
    await tap(page, confirm(page));
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });
    // A spent wright looks spent.
    await expect(card(page, 'Wren')).toHaveAttribute('data-state', 'done');

    // End turn warns once that a wright can still act, then ends on the second tap.
    await tap(page, endTurn(page));
    await expect(endTurn(page)).toContainText('Confirm');
    await expect(endTurn(page)).toContainText('yet to act');
    expect((await history(page)).some((a) => a.type === 'endTurn')).toBe(false);
    await shot(page, 'input2/06-end-turn-warns');
    await tap(page, endTurn(page));
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'endTurn' });
    expect(await probe(page, (p) => p.mismatches())).toEqual([]);
  });

  test('C2: tapping the aimed ability keeps it aimed, chosen by hand or by the game', async ({
    page,
  }) => {
    await openBattle(page, 'situation=1');
    // By hand: a second tap on Bolt changes nothing.
    await tapTile(page, 2, 0);
    await tap(page, ability(page, 'Bolt'));
    await tap(page, ability(page, 'Bolt'));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    await expect(ability(page, 'Bolt')).toHaveAttribute('data-aiming', '');
    // A tap Bolt cannot reach keeps the aim and says why.
    await tapTile(page, 5, 5);
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt', armed: null });
    await expect(helpLine(page)).toContainText("can't reach there");
    // Cancel is the way out: one step back, to the bare wright.
    await tap(page, cancel(page));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });

    // By the game: after her move, Wren's only ability is aimed for her.
    await tapTile(page, 1, 0);
    await tapTile(page, 1, 0);
    await idle(page);
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    await expect(ability(page, 'Bolt')).toHaveAttribute('data-aiming', '');
    // The tap critic2 made: on the button that already reads as chosen.
    await tap(page, ability(page, 'Bolt'));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    // So the next tap on a target aims at it (it used to open an inspect card).
    const target = await probe(page, (p) => {
      const a = p.legal().find((x) => x.type === 'ability' && x.unit === 'wren');
      return a && a.type === 'ability' ? { x: a.x, y: a.y } : null;
    });
    expect(target).not.toBeNull();
    await tapTile(page, target!.x, target!.y);
    expect((await selection(page)).armed).toMatchObject({ type: 'ability', ability: 'bolt' });
    await expect(page.locator('.sw-insp')).toBeHidden();
    await tapTile(page, target!.x, target!.y);
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });
  });

  test('C1: a lit tile behind a wright takes the tap, not the wright', async ({ page }) => {
    // A deploy battle: the three wrights start side by side, the worst case for this.
    await openBattle(page, 'seed=11');
    await tap(page, endTurn(page));
    await idle(page);
    // Every legal move onto the tile straight behind a wright (up the screen from its feet,
    // under its body), the mover's own body included.
    const cases = await probe(page, (p) => {
      const ws = p.state().battle!.units.filter((u) => u.side === 'wright');
      const out: { mover: string; x: number; y: number; front: string }[] = [];
      for (const a of p.legal()) {
        if (a.type !== 'move') continue;
        const front = ws.find((w) => w.x === a.x + 1 && w.y === a.y + 1);
        if (front) out.push({ mover: a.unit, x: a.x, y: a.y, front: front.id });
      }
      return out;
    });
    expect(cases.length).toBeGreaterThan(0);
    const name = (id: string) => id[0]!.toUpperCase() + id.slice(1);
    for (const c of cases) {
      await tap(page, card(page, name(c.mover)));
      expect((await selection(page)).unit).toBe(c.mover);
      await tapTile(page, c.x, c.y);
      const sel = await selection(page);
      expect(sel.unit, `${c.mover} to ${c.x},${c.y} behind ${c.front}`).toBe(c.mover);
      expect(sel.armed, `${c.mover} to ${c.x},${c.y} behind ${c.front}`).toMatchObject({
        type: 'move',
        unit: c.mover,
        x: c.x,
        y: c.y,
      });
      // Drop the waiting move before the next case.
      await tap(page, cancel(page));
      expect(await selection(page)).toMatchObject({ unit: c.mover, armed: null });
    }
    await shot(page, 'input2/07-tile-behind-wright');

    // The same for an aimed ability: a target tile behind a wright takes the tap.
    const aim = await probe(page, (p) => {
      const ws = p.state().battle!.units.filter((u) => u.side === 'wright');
      for (const a of p.legal()) {
        if (a.type !== 'ability') continue;
        const front = ws.find((w) => w.x === a.x + 1 && w.y === a.y + 1);
        if (front) return { unit: a.unit, ability: a.ability, x: a.x, y: a.y };
      }
      return null;
    });
    if (aim) {
      await tap(page, card(page, name(aim.unit)));
      await tap(page, ability(page, name(aim.ability)));
      await tapTile(page, aim.x, aim.y);
      expect((await selection(page)).armed).toMatchObject({
        type: 'ability',
        unit: aim.unit,
        x: aim.x,
        y: aim.y,
      });
    }
    expect(await history(page)).toHaveLength(1);
  });
});
