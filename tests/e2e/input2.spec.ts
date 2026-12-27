/**
 * The command flow by touch on a phone, landscape and portrait (docs/archive/workstreams/input2.md and
 * input3.md): select, move, undo, ability, commit and end the turn, each the way a first-time
 * player would try it.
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
import {
  abilityButton,
  abilityName,
  ability as abilityOf,
  boot,
  copy,
  copyPattern,
  DEV_URL,
  frames,
  heroName,
  shot,
  tapTile as tapAt,
  tapCentre,
} from './helpers';
import { anyOf } from './keys-b';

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

async function tapTile(page: Page, x: number, y: number): Promise<void> {
  await tapAt(page, [x, y]);
}

const selection = (page: Page) => probe(page, (p) => p.selection());
const history = (page: Page) => probe(page, (p) => p.history().map((h) => h.action));
const unit = async (page: Page, id: string) => {
  const s = await probe(page, (p) => p.state());
  return s.battle!.units.find((u) => u.id === id)!;
};

const ability = (page: Page, name: string) => abilityButton(page, name);
const card = (page: Page, name: string) => page.locator('.sw-wcard', { hasText: name });
const move = (page: Page) => page.locator('button.sw-abil__move');
const confirm = (page: Page) => page.locator('button.sw-abil__confirm');
const cancel = (page: Page) => page.locator('button.sw-abil__cancel');
const endTurn = (page: Page) => page.locator('button.sw-end__btn');
const undo = (page: Page) => page.getByRole('button', { name: copy('hud.controls.undo') });
const helpLine = (page: Page) => page.locator('.sw-read');

// The words, from the copy table and the registry (testkeys): a rewrite breaks no check here.
const OSRIC = heroName('osric');
const WREN = heroName('wren');
const BOLT = abilityName('bolt');
const GUST = abilityName('gust');
const PICK_HERO = copyPattern('model.pickHero');
/** Osric picked: "Tap a lit tile to move Osric." or the peek's "Move: tap a lit tile. ...". */
const MOVE_OSRIC = anyOf(
  copyPattern('model.moveTo', { who: OSRIC }),
  copyPattern('battle.peek.line'),
  copyPattern('battle.peek.house'),
);
const BOLT_AIM = copyPattern('model.aim', {
  who: WREN,
  name: BOLT,
  reach: copy('model.reach.tiles', { range: copy('model.reach.span', { min: 1, max: 4 }) }),
});
const BOLT_STRAIGHT = copyPattern('words.refusal.straight', { ability: BOLT });
const CONFIRM_BOLT = copy('hud.abil.confirmLabel', { name: BOLT, warn: '' });
const STILL_ACT = anyOf(
  copyPattern('hud.idle.one'),
  copyPattern('hud.idle.two'),
  copyPattern('hud.idle.all'),
);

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
    await expect(helpLine(page)).toContainText(PICK_HERO);

    // Select: one tap. The command line says both things the wright can do (critic2 C3).
    await tapTile(page, 3, 2);
    expect((await selection(page)).unit).toBe('osric');
    // flow15: one short line, true on every screen (no "Gust to act here").
    await expect(helpLine(page)).toContainText(MOVE_OSRIC);
    await expect(page.locator('.sw-abil__who')).toHaveText(`${OSRIC}: move or act`); // literal: built in hud/abilities.ts, not in text.json;
    // The choices are labelled buttons: Move (chosen to start with) and the abilities. Cancel
    // is there from the first tap.
    await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
    await expectThumbSized(move(page));
    await expect(cancel(page)).toBeVisible();
    await shot(page, 'input2/02-selected');

    // Move (taps2, critic-casual #7): one tap commits it, no Confirm. Undo is unlimited.
    await tapTile(page, 4, 1);
    await idle(page);
    expect(await history(page)).toEqual([{ type: 'move', unit: 'osric', x: 4, y: 1 }]);
    expect(await unit(page, 'osric')).toMatchObject({ x: 4, y: 1 });
    expect((await selection(page)).unit).toBe('osric');
    await expect(confirm(page)).toBeHidden();
    await expectThumbSized(cancel(page));
    await shot(page, 'input2/03-moved');

    // Undo (D-032: a step undo, it takes back the last action) takes the move back.
    await expect(undo(page)).toBeEnabled();
    await expect(undo(page)).toContainText(copy('words.undo.label'));
    await tap(page, undo(page));
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 3, y: 2, moved: false });

    // And again, one tap (Osric is still the one chosen).
    expect((await selection(page)).unit).toBe('osric');
    await tapTile(page, 4, 1);
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 4, y: 1 });

    // Ability: pick the wright from her card, aim, preview, commit.
    await tap(page, card(page, WREN));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });
    await expectThumbSized(ability(page, BOLT));
    await tap(page, ability(page, BOLT));
    expect((await selection(page)).ability).toBe('bolt');
    await expect(ability(page, BOLT)).toHaveAttribute('data-aiming', '');
    await expect(ability(page, BOLT)).toContainText(copy('hud.abil.markedTile', { tap: 'Tap' }));
    await expect(helpLine(page)).toContainText(BOLT_AIM);
    await shot(page, 'input2/04-aiming');
    // Move takes her back to the lit tiles; Bolt aims again.
    await tap(page, move(page));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });
    await tap(page, ability(page, BOLT));
    await tapTile(page, 2, 3);
    expect((await selection(page)).armed).toMatchObject({ type: 'ability', ability: 'bolt' });
    await expect(confirm(page)).toHaveAttribute('aria-label', CONFIRM_BOLT);
    // Confirm never takes Move's slot: Move is still there, where it was.
    await expect(move(page)).toBeVisible();
    await shot(page, 'input2/05-target-waiting');
    // A second tap on the same target fires it.
    await tapTile(page, 2, 3);
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });
    // A spent wright looks spent.
    await expect(card(page, WREN)).toHaveAttribute('data-state', 'done');

    // End turn warns once that a wright can still act, then ends on the second tap.
    await tap(page, endTurn(page));
    await expect(endTurn(page)).toContainText(copy('hud.end.ask'));
    await expect(endTurn(page)).toContainText(STILL_ACT);
    expect((await history(page)).some((a) => a.type === 'endTurn')).toBe(false);
    await shot(page, 'input2/06-end-turn-warns');
    await tap(page, endTurn(page));
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'endTurn' });
    expect(await probe(page, (p) => p.mismatches())).toEqual([]);
  });

  test('taps2: a move commits on one tap, and an ability aims from the new tile', async ({
    page,
  }) => {
    await openBattle(page, 'situation=1');
    await tapTile(page, 3, 2);
    // kit11 (D-033): from (5,1) Gust has a target (K at (5,0)); from (4,1) it has none.
    await tapTile(page, 5, 1);
    await idle(page);
    // One tap: the move is made at once (Undo takes it back), and nothing waits for Confirm.
    expect(await history(page)).toEqual([{ type: 'move', unit: 'osric', x: 5, y: 1 }]);
    expect(await unit(page, 'osric')).toMatchObject({ x: 5, y: 1, moved: true });
    expect(await selection(page)).toMatchObject({ unit: 'osric', armed: null });
    await expect(confirm(page)).toBeHidden();
    const ready = page.locator('button.sw-abtn:not([disabled])').first();
    await expect(ready).toBeVisible();
    const name = (await ready.locator('.sw-abtn__name').textContent())!.trim();
    await tap(page, ready);
    expect(await selection(page)).toMatchObject({ unit: 'osric', ability: name.toLowerCase() });
    await shot(page, 'input2/ux10-move-then-aim');
    // Its targets are read from the new tile: every one is legal now.
    const legal = await probe(page, (p) =>
      p.legal().filter((a) => a.type === 'ability' && a.unit === 'osric'),
    );
    expect(legal.length).toBeGreaterThan(0);
    // Undo still takes the move back.
    await tap(page, undo(page));
    await idle(page);
    expect(await unit(page, 'osric')).toMatchObject({ x: 3, y: 2, moved: false });
    expect(await probe(page, (p) => p.mismatches())).toEqual([]);
  });

  test("ux10: a tap on a tile behind the selected wright never hits the wright's model", async ({
    page,
  }) => {
    // A run battle, the heroes auto-deployed side by side; then the bare tiles up the screen
    // from each.
    await openBattle(page, 'seed=11');
    const cases = await probe(page, (p) => {
      const b = p.state().battle!;
      const out: { w: string; x: number; y: number }[] = [];
      for (const w of b.units.filter((u) => u.side === 'wright')) {
        for (const [dx, dy] of [
          [-1, -1],
          [-1, 0],
          [0, -1],
        ]) {
          const x = w.x + dx!;
          const y = w.y + dy!;
          if (x < 0 || y < 0 || x >= b.width || y >= b.height) continue;
          if (b.units.some((u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size))
            continue;
          const t = b.tiles[y * b.width + x]!.kind;
          if (t !== 'ground' && t !== 'ice' && t !== 'water') continue;
          out.push({ w: w.id, x, y });
        }
      }
      return out;
    });
    expect(cases.length).toBeGreaterThan(0);
    const name = (id: string) => id[0]!.toUpperCase() + id.slice(1);
    for (const c of cases) {
      await tap(page, card(page, name(c.w)));
      const before = await selection(page);
      expect(before.unit).toBe(c.w);
      const n = (await history(page)).length;
      await tapTile(page, c.x, c.y);
      await idle(page);
      const after = await selection(page);
      // Lit, it moves there (taps2: one tap); unlit, the wright stays chosen and says why.
      expect(after.unit, `${c.w}: tap ${c.x},${c.y}`).toBe(c.w);
      if ((await history(page)).length > n) {
        await tap(page, undo(page));
        await idle(page);
      }
    }
    await shot(page, 'input2/ux10-tap-behind-selected');
  });

  test('C2: the aimed ability tapped again: put away by hand, kept when the game chose it', async ({
    page,
  }) => {
    await openBattle(page, 'situation=1');
    // By hand (input12, critic11): a second tap on Bolt puts it away, back to the bare wright.
    await tapTile(page, 2, 0);
    await tap(page, ability(page, BOLT));
    await tap(page, ability(page, BOLT));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });
    await tap(page, ability(page, BOLT));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    await expect(ability(page, BOLT)).toHaveAttribute('data-aiming', '');
    // A tap Bolt cannot reach keeps the aim and says why.
    await tapTile(page, 5, 5);
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt', armed: null });
    await expect(helpLine(page)).toContainText(BOLT_STRAIGHT);
    // Cancel is the way out: one step back, to the bare wright.
    await tap(page, cancel(page));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: null });

    // By the game: after her move (one tap), Wren's only ability is aimed for her.
    await tapTile(page, 1, 0);
    await idle(page);
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    await expect(ability(page, BOLT)).toHaveAttribute('data-aiming', '');
    // The tap critic2 made: on the button that already reads as chosen.
    await tap(page, ability(page, BOLT));
    expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
    // So the next tap on a target aims at it (it used to open an inspect card).
    const targets = await probe(page, (p) =>
      p
        .legal()
        .flatMap((x) => (x.type === 'ability' && x.unit === 'wren' ? [{ x: x.x, y: x.y }] : [])),
    );
    expect(targets.length).toBeGreaterThan(0);
    // Polish5 (overlay5): a cast that would do nothing is refused, so aim at one that hits.
    let target = targets[0]!;
    for (const t of targets) {
      target = t;
      await tapTile(page, t.x, t.y);
      if ((await page.locator('.sw-abil__confirm[data-none]').count()) === 0) break;
    }
    expect((await selection(page)).armed).toMatchObject({ type: 'ability', ability: 'bolt' });
    await expect(page.locator('.sw-insp')).toBeHidden();
    await tapTile(page, target.x, target.y);
    await idle(page);
    expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });
  });

  test('C1: a lit tile behind a wright takes the tap, not the wright', async ({ page }) => {
    // A run battle: the three heroes are auto-deployed side by side, the worst case for this.
    await openBattle(page, 'seed=11');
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
      await idle(page);
      const sel = await selection(page);
      expect(sel.unit, `${c.mover} to ${c.x},${c.y} behind ${c.front}`).toBe(c.mover);
      // taps2: the tap moved the wright at once.
      expect((await history(page)).at(-1), `${c.mover} to ${c.x},${c.y} behind ${c.front}`).toEqual(
        {
          type: 'move',
          unit: c.mover,
          x: c.x,
          y: c.y,
        },
      );
      // Take the move back before the next case.
      await tap(page, undo(page));
      await idle(page);
    }
    await shot(page, 'input2/07-tile-behind-wright');

    // The same for an aimed ability: a target tile behind a wright takes the tap.
    const done = (await history(page)).length;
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
    // Aimed, nothing fires until the second tap.
    expect(await history(page)).toHaveLength(done);
  });
});

/**
 * Portrait (input3): the same flow on a phone held upright. The picked wright's commands have a
 * row of their own, so Move, both abilities, Confirm and Cancel are all there and thumb-sized.
 */
for (const [w, h] of [
  [390, 844],
  [360, 780],
] as const) {
  test.describe(`the command flow, by touch, in portrait (${w}×${h})`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });

    /**
     * The dock (hud13): every shown button in the card lane and the bottom row is on screen,
     * thumb-sized and clear of its neighbours, and exactly one gold button shows (End turn, or
     * Confirm while a target waits).
     */
    async function expectCommandRow(page: Page): Promise<void> {
      const boxes = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '.tc-region[data-region="cardLane"] button, .tc-region[data-region="bottom"] button',
          ),
        ]
          .filter(
            (b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden',
          )
          .map((b) => {
            const r = b.getBoundingClientRect();
            return { name: b.className, x: r.x, y: r.y, w: r.width, h: r.height };
          }),
      );
      expect(boxes.length).toBeGreaterThanOrEqual(5);
      for (const [i, b] of boxes.entries()) {
        expect(Math.round(b.w), b.name).toBeGreaterThanOrEqual(44);
        expect(Math.round(b.h), b.name).toBeGreaterThanOrEqual(44);
        expect(b.x, b.name).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w, b.name).toBeLessThanOrEqual(w + 0.5);
        expect(b.y + b.h, b.name).toBeLessThanOrEqual(h + 0.5);
        for (const o of boxes.slice(i + 1)) {
          const apart =
            b.x + b.w <= o.x + 0.5 ||
            o.x + o.w <= b.x + 0.5 ||
            b.y + b.h <= o.y + 0.5 ||
            o.y + o.h <= b.y + 0.5;
          expect(apart, `${b.name} overlaps ${o.name}`).toBe(true);
        }
      }
      const gold = boxes.filter((b) => /sw-end__btn|sw-abil__confirm/.test(b.name));
      expect(gold.length, 'one gold button: End turn or Confirm').toBe(1);
    }

    test('select, move, aim, commit and end the turn', async ({ page }) => {
      await openBattle(page, 'situation=1');
      await expect(helpLine(page)).toContainText(PICK_HERO);
      // Nobody is picked: the coach line says what to do and the first card is pointed at. One
      // help line at a time (refine3 #10): the command row's own hint waits while the coach talks.
      await expect(page.locator('.sw-abil__hint')).toBeHidden();
      await expect(card(page, WREN)).toHaveAttribute('data-next', '');
      await expectThumbSized(endTurn(page));
      await shot(page, `input3/${w}x${h}-01-idle`);

      // Select: his ability card comes up over the dock with its cancel (hud13: no Move button;
      // a lit tile is the move, and the card is the ability).
      await tapTile(page, 3, 2);
      expect((await selection(page)).unit).toBe('osric');
      await expect(helpLine(page)).toContainText(MOVE_OSRIC);
      await expect(move(page)).toBeHidden();
      await expect(ability(page, GUST)).toBeVisible();
      await expect(cancel(page)).toBeVisible();
      await expect(card(page, WREN)).not.toHaveAttribute('data-next', '');
      await expectCommandRow(page);
      await shot(page, `input3/${w}x${h}-02-selected`);

      // A tap on a tile Osric cannot walk to keeps him picked and says why.
      const far = await probe(page, (p) => {
        const b = p.state().battle!;
        const lit = new Set(
          p
            .legal()
            .flatMap((a) => (a.type === 'move' && a.unit === 'osric' ? [`${a.x},${a.y}`] : [])),
        );
        for (let y = b.height - 1; y >= 0; y--) {
          for (let x = b.width - 1; x >= 0; x--) {
            const t = b.tiles[y * b.width + x]!;
            const taken =
              b.units.some((u) => u.x === x && u.y === y) ||
              b.spawns.some((k) => k.x === x && k.y === y);
            if (t.kind === 'ground' && !taken && !lit.has(`${x},${y}`)) {
              return { x, y };
            }
          }
        }
        return null;
      });
      expect(far).not.toBeNull();
      await tapTile(page, far!.x, far!.y);
      expect(await selection(page)).toMatchObject({ unit: 'osric', armed: null });
      await expect(helpLine(page)).toContainText(copyPattern('battle.cantWalk', { who: OSRIC }));
      await shot(page, `input3/${w}x${h}-03-cannot-walk`);

      // Move: one tap commits it (taps2); no Confirm comes up. kit11: (5,1) keeps a Gust target,
      // so Osric is still free to act after Wren's Bolt.
      await tapTile(page, 5, 1);
      await idle(page);
      expect(await unit(page, 'osric')).toMatchObject({ x: 5, y: 1 });
      await expect(confirm(page)).toBeHidden();
      await expectCommandRow(page);
      await shot(page, `input3/${w}x${h}-04-moved`);
      await expectThumbSized(undo(page));
      await expect(undo(page)).toBeEnabled();

      // Ability: pick Wren from her card, aim, preview, commit.
      await tap(page, card(page, WREN));
      await tap(page, ability(page, BOLT));
      expect((await selection(page)).ability).toBe('bolt');
      await expect(helpLine(page)).toContainText(BOLT_AIM);
      await expectCommandRow(page);
      const endAt = await endTurn(page).boundingBox();
      await tapTile(page, 2, 3);
      expect((await selection(page)).armed).toMatchObject({ type: 'ability', ability: 'bolt' });
      await expect(confirm(page)).toHaveAttribute('aria-label', CONFIRM_BOLT);
      // hud13: one gold button. Confirm stands in End turn's place while the target waits, and
      // End turn is gone till it is fired or put away (never two gold buttons side by side).
      await expect(endTurn(page)).toBeHidden();
      const confirmAt = await confirm(page).boundingBox();
      expect(Math.abs(confirmAt!.x + confirmAt!.width - (endAt!.x + endAt!.width))).toBeLessThan(2);
      await expectCommandRow(page);
      await shot(page, `input3/${w}x${h}-05-target-waiting`);
      await tap(page, confirm(page));
      await idle(page);
      expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });

      // Wren has acted. The line comes from the same state as the checkmarks (hint2, critic #9):
      // it names only the two still free; one card is pointed at.
      await expect(card(page, WREN)).toHaveAttribute('data-state', 'done');
      // guide17: the line names only the heroes with a move that helps (one or both).
      // fix25b: when a free hero has nothing that helps, it reads "the one who can help now".
      await expect(helpLine(page)).toContainText(
        anyOf(
          copyPattern('model.bothCan'),
          copyPattern('model.stillFree'),
          copyPattern('model.onlyHelps'),
          copyPattern('model.theyHelp'),
        ),
      );
      await expect(page.locator('.sw-wcard[data-next]')).toHaveCount(1);
      await shot(page, `input3/${w}x${h}-06-next-wright`);

      await tap(page, endTurn(page));
      await expect(endTurn(page)).toContainText(copy('hud.end.ask'));
      await tap(page, endTurn(page));
      await idle(page);
      expect((await history(page)).at(-1)).toMatchObject({ type: 'endTurn' });
      expect(await probe(page, (p) => p.mismatches())).toEqual([]);
    });
  });
}

/**
 * The path a playtester took and could not read (input3): pick Wren, tap Bolt, tap a target,
 * confirm. Every step has to show on the HUD: who is picked, what is armed and what it does,
 * who the target hit touches, and one loud Confirm.
 */
for (const [w, h] of [
  [844, 390],
  [390, 844],
] as const) {
  test.describe(`Wren casts a Bolt: every step is signalled (${w}x${h})`, () => {
    test.use({ ...PHONE, viewport: { width: w, height: h } });

    test('pick, arm, target, confirm', async ({ page }) => {
      await openBattle(page, 'situation=1');
      const bolt = ability(page, BOLT);
      const shots = `input3/bolt-${w}x${h}`;

      // 1. Pick: her card lights and the commands are hers.
      await tap(page, card(page, WREN));
      await expect(card(page, WREN)).toHaveAttribute('aria-pressed', 'true');
      await expect(bolt).toBeVisible();
      await shot(page, `${shots}-1-picked`);

      // 2. Arm: the button stays pressed and becomes the panel. Upright, the dock has no
      // ability buttons (hud13): the ability card is the button, and it stays up while she aims.
      const upright = h > w;
      await tap(page, bolt);
      if (upright) {
        expect(await selection(page)).toMatchObject({ unit: 'wren', ability: 'bolt' });
        await expect(bolt).toContainText(copyPattern('kit.bolt.line', { range: '1–4' }));
        await expect(cancel(page)).toBeVisible();
      } else {
        await expect(bolt).toHaveAttribute('aria-pressed', 'true');
        await expect(bolt).toHaveAttribute('data-aiming', '');
        await expect(bolt).toContainText('Hits 3 · range 1–4'); // literal: abilityStat builds it in code
        await expect(bolt).toContainText(abilityOf('bolt').action);
        await expect(bolt.locator('.sw-abtn__tip')).toHaveText(
          copy('hud.abil.markedTile', { tap: 'Tap' }),
        );
      }
      await expect(card(page, WREN)).toHaveAttribute('aria-pressed', 'true');
      await expect(helpLine(page)).toContainText(BOLT_AIM);
      await shot(page, `${shots}-2-armed`);

      // A tile Bolt cannot reach: still armed, and the line says why (never silence).
      await tapTile(page, 5, 5);
      await expect(helpLine(page)).toContainText(BOLT_STRAIGHT);
      await expect(helpLine(page)).toHaveAttribute('data-nudge', '');
      if (upright) expect((await selection(page)).ability).toBe('bolt');
      else await expect(bolt).toHaveAttribute('data-aiming', '');

      // 3. Target: the panel names who is hit, Confirm is the one filled button (upright, the
      // board's preview names it, and Confirm takes End turn's place: one gold button, hud13).
      await tapTile(page, 2, 3);
      if (upright) {
        expect((await selection(page)).armed).not.toBeNull();
        await expect(endTurn(page)).toBeHidden();
      } else {
        await expect(bolt).toHaveAttribute('data-pending', '');
        await expect(bolt).toHaveAttribute('aria-pressed', 'true');
        await expect(bolt.locator('.sw-abtn__text')).toContainText(
          copyPattern('outcome.kills', {}, { flags: 'i' }),
        );
      }
      await expect(confirm(page)).toBeVisible();
      await expect(confirm(page)).toHaveClass(/sw-hb--primary/);
      await expectThumbSized(confirm(page));
      const fits = await confirm(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      expect(fits, 'the word Confirm fits its button').toBe(true);
      const [confirmBg, panelBg] = await Promise.all(
        [confirm(page), bolt].map((l) => l.evaluate((el) => getComputedStyle(el).backgroundColor)),
      );
      expect(confirmBg, 'Confirm is the only filled command').not.toBe(panelBg);
      await shot(page, `${shots}-3-target`);

      // 4. Confirm: the bolt is cast and Wren reads spent.
      await tap(page, confirm(page));
      await idle(page);
      expect((await history(page)).at(-1)).toMatchObject({ type: 'ability', ability: 'bolt' });
      await expect(card(page, WREN)).toHaveAttribute('data-state', 'done');
      await shot(page, `${shots}-4-cast`);
      expect(await probe(page, (p) => p.mismatches())).toEqual([]);
    });

    test('a command that cannot be used still answers a tap', async ({ page }) => {
      await openBattle(page, 'situation=1');
      // Osric after his move: Move is spent (and Gust may have nothing to push).
      await tapTile(page, 3, 2);
      await tapTile(page, 4, 1);
      await idle(page);
      expect(await unit(page, 'osric')).toMatchObject({ x: 4, y: 1, moved: true });
      // Upright, the dock has no Move button (hud13: a move is the board's own tap).
      if (w > h) {
        await expect(move(page)).toBeDisabled();
        await tapCentre(page, move(page));
        await frames(page);
        await expect(helpLine(page)).toContainText(copy('battle.moved', { who: OSRIC }));
        await expect(helpLine(page)).toHaveAttribute('data-nudge', '');
      }
      const gust = ability(page, GUST);
      await expect(gust).toBeVisible();
      if (await gust.isDisabled()) {
        await tapCentre(page, gust);
        await frames(page);
        await expect(helpLine(page)).toContainText(
          anyOf(
            copyPattern('battle.noTargetHere', { name: GUST }),
            copyPattern('battle.noTargetMove', { name: GUST }),
          ),
        );
      }
      expect((await selection(page)).unit).toBe('osric');
    });
  });
}
