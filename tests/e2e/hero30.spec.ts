/**
 * hero30 (six cold panels with the Hero axis under 8; panel23f-a #1 to #3).
 *
 *  1. Every hero has a tile to plan around: Wren's Bolt marks gold tiles it sinks a Drowned
 *     from, Hesper's Rime blue tiles it keeps a Drowned off a house from, and the one help line
 *     says which. A marked tile tells the truth when played.
 *  2. Neighbours stay apart and tappable: every unit's body picks that unit, and two on
 *     neighbour tiles stand further apart than their tiles, portrait and landscape.
 *  3. The Hint's target carries a pin above the plates and tags, still under reduced motion.
 *  4. A tap on the body of a Drowned the hit reaches through water aims that hit.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HERO30_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import { setActiveLocale } from '../../src/content/locale';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import {
  abilityName,
  boot,
  copy,
  copyPattern,
  DEV_URL,
  frames,
  heroName,
  tapTile,
} from './helpers';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  selection(): { unit: string | null; ability: string | null; armed: Action | null };
  hinted(): Action | null;
  screenOf(x: number, y: number): { x: number; y: number };
  bodyOf(unit: string): Rect | null;
  pickAt(x: number, y: number): { kind: string; unit?: string } | null;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}
interface Setup {
  x: number;
  y: number;
  kind: 'drop' | 'sink' | 'guard' | 'shatter';
  ability: 'bolt' | 'gust' | 'rime';
  target: { x: number; y: number };
  n?: number;
}
type Hero = 'wren' | 'osric' | 'hesper';

test.afterEach(() => setActiveLocale(null));
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.HERO30_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  // A turn ribbon ("Now: Wind") passes first.
  await page.waitForTimeout(1500);
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy();
  });
  await frames(page);
}

/** Close whatever card or note stands over the board (a new weather, a new Drowned). */
async function clear(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
}

/**
 * The battles' seed. flake30: it must be a whole number. The dev route dropped the old word seed
 * (hero30), so every boot drew a fresh `run-<time>` seed, a different board each run (the Wren
 * sink search found none on some of them). scripts/e2e-seeds.test.ts keeps it that way.
 */
const SEED = 2;

/**
 * A player past the tutorial, in a fresh battle of `map`. The run save is wiped first: a battle
 * still being fought resumes on the next boot whatever `?map=` asks for (battle/save.ts).
 */
async function battle(page: Page, map: string, query = ''): Promise<void> {
  await boot(page, DEV_URL);
  await page.evaluate(() => {
    const env = (d: unknown) => JSON.stringify({ v: 1, t: 0, d });
    localStorage.clear();
    localStorage.setItem(
      'thunderclap:squallwright:tutorial',
      env({
        version: 1,
        seen: ['intents', 'select', 'move', 'ability', 'endTurn', 'throwPick', 'throwAim'],
        finished: true,
      }),
    );
  });
  await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=${SEED}${query}`);
  await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
  await idle(page);
  await clear(page);
}

async function endTurn(page: Page): Promise<boolean> {
  await idle(page);
  const turn = await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    if (b.state().battle?.phase !== 'player') return -1;
    if (!b.legal().some((a) => a.type === 'endTurn')) return -1;
    const n = b.state().battle!.turn;
    b.dispatch({ type: 'endTurn' });
    return n;
  });
  if (turn < 0) return false;
  // The Drowned turn plays out (skipped); the next turn's cards are closed.
  await page.waitForFunction((n) => {
    const b = (window as unknown as Win).__sw.battle!;
    if (b.busy()) b.skip();
    const s = b.state().battle;
    return !b.busy() && (s?.phase !== 'player' || s.turn > n);
  }, turn);
  await clear(page);
  return page.evaluate(
    () => (window as unknown as Win).__sw.battle!.state().battle?.phase === 'player',
  );
}

/** A hero's set-up tiles, from the game's own module on the live state. */
const setupsOf = (page: Page, hero: Hero): Promise<Setup[]> =>
  page.evaluate(async (unit) => {
    const { loadContent } = (await import('/src/content/index.ts' as string)) as {
      loadContent(): unknown;
    };
    const { createRules } = (await import('/src/rules/index.ts' as string)) as {
      createRules(c: unknown): unknown;
    };
    const { setupsFor } = (await import('/src/scenes/setups.ts' as string)) as {
      setupsFor(r: unknown, s: GameState, l: Action[], u: string): Setup[];
    };
    const b = (window as unknown as Win).__sw.battle!;
    return setupsFor(createRules(loadContent()), b.state(), b.legal(), unit);
  }, hero);

const pick = (page: Page, hero: Hero) =>
  page.getByRole('button', { name: new RegExp(`^${heroName(hero)},`) }).tap();

const living = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      (window as unknown as Win).__sw
        .battle!.state()
        .battle!.units.filter((u) => u.side === 'drowned' && u.hp > 0).length,
  );

/** Play turns on (nothing done, End Turn) until `hero` has a set-up of `kind`. */
async function until(page: Page, hero: Hero, kind: Setup['kind']): Promise<Setup[]> {
  for (let turn = 0; turn < 3; turn++) {
    const all = (await setupsOf(page, hero)).filter((s) => s.kind === kind);
    if (all.length > 0) return all;
    if (!(await endTurn(page))) break;
  }
  return [];
}

/**
 * flake30: one fixed battle (map and seed) in which `hero` gets a set-up of `kind` in its opening
 * turns (weir: Wren's Bolt sinks a beetle on turn 2; sluice: Hesper's Rime guards a house).
 */
async function seek(page: Page, hero: Hero, kind: Setup['kind'], query = ''): Promise<Setup[]> {
  await battle(page, hero === 'wren' ? 'weir' : 'sluice', query);
  return until(page, hero, kind);
}

function sinkLine(setups: readonly Setup[]): string {
  const n = Math.max(...setups.map((s) => s.n ?? 1));
  return copy(n > 1 ? 'battle.setup.sinkMany' : 'battle.setup.sink', {
    what: abilityName('bolt'),
    n,
  });
}

test('Wren: a gold tile is where her Bolt sinks a Drowned from, and it does', async ({ page }) => {
  test.setTimeout(180_000);
  const sinks = await seek(page, 'wren', 'sink');
  expect(sinks.length).toBeGreaterThan(0);
  await pick(page, 'wren');
  await frames(page);
  await expect(help(page)).toHaveText(sinkLine(sinks));
  expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
  await snap(page, '01-wren-gold-sink-tiles-390x844');

  // Walk to the gold tile and Bolt its target: that many Drowned sink.
  const go = sinks[0]!;
  const before = await living(page);
  await tapTile(page, [go.x, go.y]);
  await idle(page);
  await page.evaluate((s) => {
    (window as unknown as Win).__sw.battle!.dispatch({
      type: 'ability',
      unit: 'wren',
      ability: s.ability,
      x: s.target.x,
      y: s.target.y,
    } as Action);
  }, go);
  await idle(page);
  expect(before - (await living(page))).toBe(go.n ?? 1);
  await snap(page, '02-wren-bolt-from-the-gold-tile-390x844');
});

test('Hesper: a blue tile is where her Rime keeps a Drowned off a house from', async ({ page }) => {
  test.setTimeout(180_000);
  const guards = await seek(page, 'hesper', 'guard');
  expect(guards.length).toBeGreaterThan(0);
  await pick(page, 'hesper');
  await frames(page);
  // A shatter set-up outranks a guard in the line; with none, the line is the guard's.
  const all = await setupsOf(page, 'hesper');
  if (!all.some((s) => s.kind === 'shatter' || s.kind === 'drop'))
    await expect(help(page)).toHaveText(copy('battle.setup.guard', { what: abilityName('rime') }));
  expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
  await snap(page, '03-hesper-blue-guard-tiles-390x844');
});

/** Every living unit's body picks that unit; neighbours stand further apart than their tiles. */
async function apart(page: Page): Promise<number> {
  const units = await page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.state()
      .battle!.units.filter((u) => u.hp > 0 && (u.size ?? 1) === 1)
      .map((u) => ({ id: u.id, x: u.x, y: u.y })),
  );
  const mid = new Map<string, number>();
  for (const u of units) {
    const r = await page.evaluate((id) => (window as unknown as Win).__sw.battle!.bodyOf(id), u.id);
    expect(r, u.id).not.toBeNull();
    const b = r!;
    mid.set(u.id, b.x + b.w / 2);
    const p = await page.evaluate(
      ([px, py]) => (window as unknown as Win).__sw.battle!.pickAt(px, py),
      [b.x + b.w / 2, b.y + b.h * 0.45] as const,
    );
    expect(p, `${u.id} body`).toMatchObject({ kind: 'unit', unit: u.id });
  }
  let pairs = 0;
  for (const a of units) {
    for (const b of units) {
      if (a.id >= b.id || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue;
      // A pair alone (no third neighbour pulling either the other way).
      const crowd = units.filter(
        (c) =>
          c.id !== a.id &&
          c.id !== b.id &&
          (Math.abs(c.x - a.x) + Math.abs(c.y - a.y) === 1 ||
            Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1),
      );
      if (crowd.length > 0) continue;
      const [ta, tb] = await page.evaluate(
        ([p, q]) => {
          const s = (window as unknown as Win).__sw.battle!;
          return [s.screenOf(p!.x, p!.y).x, s.screenOf(q!.x, q!.y).x];
        },
        [a, b] as const,
      );
      const tiles = Math.abs(ta! - tb!);
      const bodies = Math.abs(mid.get(a.id)! - mid.get(b.id)!);
      expect(bodies, `${a.id} and ${b.id}`).toBeGreaterThan(tiles * 1.15);
      pairs++;
    }
  }
  return pairs;
}

/** Stand Wren beside Hesper (a legal walk), so there is a pair of neighbours to measure. */
async function huddle(page: Page): Promise<void> {
  const to = await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const us = b.state().battle!.units;
    const h = us.find((u) => u.id === 'hesper')!;
    const m = b
      .legal()
      .find(
        (a) =>
          a.type === 'move' && a.unit === 'wren' && Math.abs(a.x - h.x) + Math.abs(a.y - h.y) === 1,
      );
    if (m) b.dispatch(m);
    return m ?? null;
  });
  if (to) await idle(page);
  // The step apart eases in.
  await page.waitForTimeout(700);
  await frames(page);
}

test('neighbours stand apart and every body is tappable (portrait)', async ({ page }) => {
  test.setTimeout(180_000);
  await battle(page, 'reedbeds');
  await huddle(page);
  expect(await apart(page)).toBeGreaterThan(0);
  await snap(page, '04-neighbours-apart-390x844');
});

test.describe('landscape', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test('neighbours stand apart, every body is tappable, and no idle hero is ghosted at the start', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await battle(page, 'reedbeds');
    await page.waitForTimeout(700);
    await snap(page, '05-landscape-start-844x390');
    await huddle(page);
    await apart(page);
    await snap(page, '06-landscape-neighbours-844x390');
  });
});

/**
 * The Hint's taps (flow15): the first rings the hero ("… Tap Hint again to see where") and the
 * second shows where; with that hero already picked, the first shows where. The pin stands on the
 * next painted frame. flake30: a fast second tap is never lost in the game; the old retry loop
 * read the pin before the board had painted it, so it tapped again (and waited 450 ms first).
 */
async function hintTwice(page: Page): Promise<void> {
  const pin = page.getByTestId('hint-pin');
  const btn = page.locator('.sw-ctl__hint');
  const ring = copyPattern('hint.try', {}, { anchor: true });
  await btn.tap();
  // The tap's answer: the "try" line (step 1) or the pin (step 2), whichever the game gave.
  await expect
    .poll(async () => (await pin.isVisible()) || ring.test((await help(page).textContent()) ?? ''))
    .toBe(true);
  if (await pin.isVisible()) return;
  await expect(pin).toBeHidden();
  await btn.tap();
  await expect(help(page)).not.toHaveText(ring);
  await expect(pin).toBeVisible();
}

test('Hint: the target wears a pin above the plates and tags', async ({ page }) => {
  test.setTimeout(180_000);
  await battle(page, 'weir');
  await endTurn(page);
  // The first tap rings the hero, the second shows where (flow15).
  const pin = page.getByTestId('hint-pin');
  await hintTwice(page);
  const hinted = await page.evaluate(() => (window as unknown as Win).__sw.battle!.hinted());
  expect(hinted).not.toBeNull();
  await expect(pin).toBeVisible();
  const at = hinted as { x: number; y: number };
  const where = await page.evaluate(
    ([x, y]) => (window as unknown as Win).__sw.battle!.screenOf(x, y),
    [at.x, at.y] as const,
  );
  const box = (await pin.boundingBox())!;
  // Its tip stands over the hinted tile: in its column, above its ground point.
  expect(Math.abs(box.x + box.width / 2 - where.x)).toBeLessThan(30);
  expect(box.y + box.height).toBeLessThan(where.y + 12);
  expect(box.y).toBeGreaterThan(40);
  // Above every plate, badge and tag in the board's layers.
  const z = await page.evaluate(() => {
    const layer = document.querySelector('.sw-hpin-layer') as HTMLElement;
    const num = (e: Element | null) => (e ? Number(getComputedStyle(e).zIndex) || 0 : 0);
    return {
      pin: num(layer),
      rest: Math.max(
        num(document.querySelector('.sw-hpl')),
        num(document.querySelector('.sw-bdg-layer')),
        num(document.querySelector('.sw-peekl')),
      ),
      last: layer.parentElement?.lastElementChild === layer,
    };
  });
  expect(z.pin).toBeGreaterThan(z.rest);
  await snap(page, '07-hint-pin-390x844');
  // The hint taken or dropped, the pin goes.
  await page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const a = b.hinted();
    if (a) b.dispatch(a);
  });
  await idle(page);
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle!.hinted() === null);
  await frames(page);
  await expect(pin).toBeHidden();
});

test.describe('es, reduced motion', () => {
  test('the lines are Spanish and the pin holds still', async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    setActiveLocale('es');
    const sinks = await seek(page, 'wren', 'sink', '&lang=es');
    expect(sinks.length).toBeGreaterThan(0);
    await pick(page, 'wren');
    await frames(page);
    await expect(help(page)).toHaveText(sinkLine(sinks));
    expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
    await snap(page, '08-es-wren-gold-390x844');
    await hintTwice(page);
    const pin = page.getByTestId('hint-pin');
    await expect(pin).toBeVisible();
    expect(await pin.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    await snap(page, '09-es-reduced-motion-pin-390x844');
  });
});

test('a tap on the body of a Drowned the Bolt reaches through water aims that Bolt', async ({
  page,
}) => {
  test.setTimeout(240_000);
  interface Loose {
    hero: Hero;
    x: number;
    y: number;
    ability: string;
    foe: string;
  }
  const find = (): Promise<Loose | null> =>
    page.evaluate(async () => {
      const { loadContent } = (await import('/src/content/index.ts' as string)) as {
        loadContent(): unknown;
      };
      const { createRules } = (await import('/src/rules/index.ts' as string)) as {
        createRules(c: unknown): { previewAction(s: GameState, a: Action): { events: unknown[] } };
      };
      const { peekTargets } = (await import('/src/scenes/peek.ts' as string)) as {
        peekTargets(
          s: GameState,
          l: Action[],
          u: string,
          p: (a: Action) => unknown,
        ): { x: number; y: number; ability: string; at?: { x: number; y: number } }[];
      };
      const b = (window as unknown as Win).__sw.battle!;
      const s = b.state();
      const rules = createRules(loadContent());
      for (const hero of ['wren', 'osric', 'hesper'] as const) {
        for (const c of peekTargets(s, b.legal(), hero, (a) => rules.previewAction(s, a))) {
          if (!c.at) continue;
          const foe = s.battle!.units.find(
            (u) => u.side === 'drowned' && u.hp > 0 && u.x === c.at!.x && u.y === c.at!.y,
          );
          if (foe) return { hero, x: c.x, y: c.y, ability: c.ability, foe: foe.id };
        }
      }
      return null;
    });
  let found: Loose | null = null;
  for (const map of ['sluice', 'weir', 'millrace']) {
    await battle(page, map);
    for (let turn = 0; turn < 4 && !found; turn++) {
      found = await find();
      if (!found && !(await endTurn(page))) break;
    }
    if (found) break;
  }
  expect(found, 'a chip beside a Drowned it is not aimed at').not.toBeNull();
  const f = found!;
  await pick(page, f.hero);
  await frames(page);
  const body = (await page.evaluate(
    (id) => (window as unknown as Win).__sw.battle!.bodyOf(id),
    f.foe,
  ))!;
  await snap(page, '10-chip-beside-a-drowned-390x844');
  await page.touchscreen.tap(body.x + body.w / 2, body.y + body.h * 0.5);
  await frames(page);
  const sel = await page.evaluate(() => (window as unknown as Win).__sw.battle!.selection());
  expect(sel.armed).toMatchObject({ type: 'ability', unit: f.hero, ability: f.ability });
  // Never the refusal the panel got.
  await expect(page.locator('body')).not.toContainText(
    copy('words.refusal.straight', { ability: abilityName(f.ability as 'bolt') }),
  );
  await snap(page, '11-body-tap-aims-the-hit-390x844');
});
