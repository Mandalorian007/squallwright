/**
 * hint34 (panel 23i-a), upright on a phone, following the Hint through a daily and campaign
 * battles:
 *  1. The ★ "Hint plays safe" note is said once a turn; after it, a Hint tap shows where at once.
 *  2. The Hint's hero price reads as the board chip reads ("Osric −1, Hesper −1").
 *  3. No "Tap End turn." line while a hero can still act.
 *  4. (panel 23i-b #4) A turn whose note says the Hint misses the ★ never says "Sets up ★".
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HINT34_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
  hinted(): Action | null;
}
interface Win {
  __sw: { battle: Probe | null };
}
type Step = Action & { unit: string; x: number; y: number; ability?: string };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SHOTS = process.env.HINT34_SHOTS;
async function snap(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await frames(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function seen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const env = (v: unknown) => JSON.stringify({ v: 1, t: 1, d: v });
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      env({ motion: 'auto', text: 'normal', haptics: true }),
    );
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

/** The page's clock reads noon UTC of `date` from its first script on. */
async function today(page: Page, date: string): Promise<void> {
  await page.addInitScript(
    (at) => {
      const Real = Date;
      const off = at - Real.now();
      class Shifted extends Real {
        constructor(...a: unknown[]) {
          if (a.length === 0) super(Real.now() + off);
          else super(...(a as [number]));
        }
        static override now(): number {
          return Real.now() + off;
        }
      }
      (window as unknown as { Date: DateConstructor }).Date = Shifted as unknown as DateConstructor;
    },
    Date.parse(`${date}T12:00:00Z`),
  );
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

async function clearCards(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const go = page.getByTestId('intro-go');
    if (!(await go.isVisible().catch(() => false))) break;
    await go.tap();
    await frames(page);
  }
  await idle(page);
}

const phase = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.phase ?? 'gone');
const turnOf = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state().battle?.turn ?? -1);

async function endTurn(page: Page): Promise<void> {
  await idle(page);
  const turn = await turnOf(page);
  await page.evaluate(() => (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' }));
  await page.waitForFunction((n) => {
    const b = (window as unknown as Win).__sw.battle!;
    if (b.busy()) b.skip();
    const s = b.state().battle;
    return !b.busy() && (s?.phase !== 'player' || s.turn > n);
  }, turn);
  await clearCards(page);
}

const help = (page: Page) => page.locator('.sw-read[data-help] .sw-read__body');
const hintBtn = (page: Page) => page.locator('.sw-ctl__hint');
const pin = (page: Page) => page.getByTestId('hint-pin');

/**
 * Heroes that can still act this turn, as End turn's guard counts them ("2 can act"): a legal
 * move or ability left, and the hero's ability not yet used (a hero who has acted may still
 * walk, but End turn does not count that).
 */
const canAct = (page: Page) =>
  page.evaluate(() => {
    const b = (window as unknown as Win).__sw.battle!;
    const ids = new Set<string>();
    for (const a of b.legal())
      if ((a.type === 'move' || a.type === 'ability') && 'unit' in a) ids.add(a.unit as string);
    return b
      .state()
      .battle!.units.filter((u) => ids.has(u.id) && !u.acted && !u.frozen)
      .map((u) => u.id);
  });

interface Tap {
  line: string;
  pinned: boolean;
}

/** Tap Hint until its pin shows (at most twice). The taps, and the step if there is one. */
async function hintStep(
  page: Page,
  onTap?: (tap: Tap) => Promise<void>,
): Promise<{ step: Step | null; taps: Tap[] }> {
  const taps: Tap[] = [];
  for (let n = 0; n < 2; n++) {
    const btn = hintBtn(page);
    if (!(await btn.isVisible()) || !(await btn.isEnabled())) return { step: null, taps };
    await btn.tap();
    await frames(page);
    await page.waitForTimeout(120);
    const line = (
      (await help(page)
        .textContent()
        .catch(() => '')) ?? ''
    ).trim();
    const act = (await page.evaluate(() =>
      (window as unknown as Win).__sw.battle!.hinted(),
    )) as Step | null;
    const pinned =
      !!act && (act.type === 'move' || act.type === 'ability') && (await pin(page).isVisible());
    taps.push({ line, pinned });
    await onTap?.({ line, pinned });
    if (pinned) return { step: act, taps };
    if (!act || act.type === 'endTurn') return { step: null, taps };
  }
  return { step: null, taps };
}

/** The warning on the chip over the hinted ability's tile, if that chip shows. */
const chipWarn = (page: Page, s: Step) =>
  page.evaluate((aim) => {
    const el = document.querySelector<HTMLElement>(`.sw-peek[data-on="true"][data-aim="${aim}"]`);
    if (!el) return null;
    const w = el.querySelector<HTMLElement>('.sw-peek-warn');
    return w?.dataset.on === 'true' ? (w.textContent ?? '') : '';
  }, `${s.ability}@${s.x},${s.y}`);

/** "Osric −1"-style items said in a line. */
const PRICE = /([A-ZÁÉÍÓÚÑ][\p{L}]+) −(\d+)/gu;
const heroPrices = (line: string, heroes: string[]) =>
  [...line.matchAll(PRICE)].filter((m) => heroes.includes(m[1]!)).map((m) => `${m[1]} −${m[2]}`);

const END = copy('hint.endTurn', { head: '' }).trim();
/**
 * The bare "… Tap End turn." line (nobody free). words36: the idle lines ("Wren and Osric:
 * nothing useful left. Tap End turn.") end the same way, so they are told apart by their colon.
 */
const bareEnd = (line: string): boolean =>
  line.endsWith(END) && !line.slice(0, line.length - END.length).includes(':');
const CLAIMS = [copy('hint.bonusSetup'), copy('hint.hold')];

interface Tally {
  notes: number[];
  /** Chips that warned of a hero's health, checked against the line. */
  priced: number;
  afterNote: number;
  chipped: number;
  ends: number;
  log: string[];
}

/** Follow the Hint to the battle's end (or `turns` turns), checking all three on the way. */
async function follow(page: Page, need: string | null, turns: number, tally: Tally) {
  const heroes = await page.evaluate(() =>
    (window as unknown as Win).__sw
      .battle!.state()
      .battle!.units.filter((u) => u.side === 'wright')
      .map((u) => u.id),
  );
  const names = heroes.map((h) => h.charAt(0).toUpperCase() + h.slice(1));
  for (let t = 0; t < turns && (await phase(page)) === 'player'; t++) {
    const turn = await turnOf(page);
    let notes = 0;
    for (let n = 0; n < 8 && (await phase(page)) === 'player'; n++) {
      const before = notes;
      const h = await hintStep(page, async (tap) => {
        if (need && tap.line.includes(need) && notes === 0) await snap(page, `note-T${turn}`);
      });
      for (const tap of h.taps) {
        tally.log.push(`T${turn}${tap.pinned ? '*' : ' '} ${tap.line}`);
        if (need && tap.line.includes(need)) notes++;
      }
      // 1. After the turn's note, the next hero's Hint goes straight to the pin.
      if (need && before > 0 && h.step) {
        if (h.taps[0]?.pinned) tally.afterNote++;
        else tally.log.push('  !! a second tap was needed after the note');
      }
      const last = h.taps.at(-1)?.line ?? '';
      if (!h.step) {
        // 3. "Tap End turn." only with nobody free.
        if (bareEnd(last)) {
          tally.ends++;
          const free = await canAct(page);
          expect(free, `${last} while ${free.join(', ')} can act`).toEqual([]);
        }
        break;
      }
      // 2. The hero price is the chip's.
      if (h.step.type === 'ability') {
        const warn = await chipWarn(page, h.step);
        tally.log.push(`  chip ${warn === null ? '(none)' : JSON.stringify(warn)}`);
        if (warn !== null) {
          tally.chipped++;
          if (warn) tally.priced++;
          const said = heroPrices(last, names);
          const chip = warn ? warn.split(', ') : [];
          expect(said, `"${last}" vs chip "${warn}"`).toEqual(chip);
          if (chip.length) await snap(page, `price-T${turn}-${n}`);
        }
      }
      await page.evaluate(
        (a) => (window as unknown as Win).__sw.battle!.dispatch(a),
        h.step as Action,
      );
      await idle(page);
      await clearCards(page);
    }
    expect(notes, tally.log.join('\n')).toBeLessThanOrEqual(1);
    // panel 23i-b #4: a turn whose note says the Hint misses the ★ never claims to set it up.
    if (notes > 0)
      for (const l of tally.log.filter((x) => x.startsWith(`T${turn}`)))
        for (const c of CLAIMS) expect(l, l).not.toContain(c);
    tally.notes.push(notes);
    if ((await phase(page)) !== 'player') break;
    await endTurn(page);
  }
  expect(
    tally.log.filter((l) => l.includes('!!')),
    tally.log.join('\n'),
  ).toEqual([]);
}

test('Daily 12-28: the ★ note once a turn, prices as the chips, End turn only when done', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await seen(page);
  await today(page, '2026-12-28');
  await boot(page, DEV_URL);
  await page.getByTestId('daily').click();
  await expect(page.locator('#app[data-scene="battle"]')).toBeAttached();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await clearCards(page);
  // The calm opening turn, before any move: no "At risk" on the pill.
  await expect(page.getByTestId('bonus-chip')).not.toHaveAttribute('data-outlook', /./);
  const tally: Tally = { notes: [], priced: 0, afterNote: 0, chipped: 0, ends: 0, log: [] };
  await follow(page, copy('hint.need.chainKill'), 8, tally);
  const log = tally.log.join('\n');
  test.info().annotations.push({ type: 'hint34', description: log });
  // Said on turn 1's first Hint, and the heroes after it went to the pin in one tap.
  expect(tally.notes[0], log).toBe(1);
  expect(tally.afterNote, log).toBeGreaterThan(0);
});

test('campaign boards: prices as the chips, End turn only when nothing is left', async ({
  page,
}) => {
  test.setTimeout(360_000);
  await seen(page);
  const tally: Tally = { notes: [], priced: 0, afterNote: 0, chipped: 0, ends: 0, log: [] };
  for (const [map, seed] of [
    ['sluice', 3],
    ['reedbeds', 5],
    ['the-spit', 2],
  ] as const) {
    await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=${seed}`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await clearCards(page);
    tally.log.push(`-- ${map} ${seed}`);
    await follow(page, null, 6, tally);
  }
  const log = tally.log.join('\n');
  test.info().annotations.push({ type: 'hint34', description: log });
  expect(tally.chipped, log).toBeGreaterThan(0);
});

for (const date of ['2026-12-16', '2026-12-31']) {
  test(`Daily ${date}: a step that hurts a hero says so, as its chip does`, async ({ page }) => {
    test.setTimeout(180_000);
    await seen(page);
    await today(page, date);
    await boot(page, DEV_URL);
    await page.getByTestId('daily').click();
    await page.waitForFunction(
      () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
    );
    await clearCards(page);
    const tally: Tally = { notes: [], priced: 0, afterNote: 0, chipped: 0, ends: 0, log: [] };
    await follow(page, null, 6, tally);
    const log = tally.log.join('\n');
    test.info().annotations.push({ type: 'hint34', description: log });
    expect(tally.priced, log).toBeGreaterThan(0);
  });
}
