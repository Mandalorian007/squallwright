/**
 * hint37 (panel 23l-a, live fb72c31), following the Hint on a phone:
 *  1. A Hint line names its gain before its price ("Saves a house. Osric −1, Hesper −1."), and
 *     a Bolt at a hero's tile never reads "through Osric".
 *  2. The Hint button is never off or covered through the player's own playback (a double kill,
 *     the ★): `elementFromPoint` at its centre is the button on every frame, and a tap there is
 *     held and shows the Hint once the playback settles.
 *  3. The ★ note comes with its move on the same tap: the pin shows, the move's hero is picked.
 *  4. Every move line says "Move" ("Move Osric to the arrow, then Gust.").
 * Each line is measured on the board, after animations, uncut in its read bar.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to HINT37_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, copy, copyPattern, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  dispatch(action: Action): unknown;
  busy(): boolean;
  hintTimes(): number[];
  skip(): void;
  hinted(): Action | null;
  selection(): { unit: string | null };
}
interface Win {
  __sw: { battle: Probe | null };
}
type Step = Action & { unit: string; x: number; y: number; ability?: string };

const SHOTS = process.env.HINT37_SHOTS;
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

/** The read bar's line is whole: nothing clamped away, nothing spilling its card. */
const uncut = (page: Page) =>
  page.evaluate(() => {
    const line = document.querySelector<HTMLElement>('.sw-read__line');
    const card = document.querySelector<HTMLElement>('.sw-read');
    if (!line || !card) return 'no read bar';
    if (line.scrollHeight > line.clientHeight + 1)
      return `line cut ${line.scrollHeight}>${line.clientHeight}`;
    // readout.ts fitLine: on its side the card cutting its line counts too.
    if (innerWidth > innerHeight && card.scrollHeight > card.clientHeight + 1)
      return `card cut ${card.scrollHeight}>${card.clientHeight}`;
    return '';
  });

const NOTES = [copyPattern('hint.tryOutBy'), copyPattern('hint.tryOut')];
/** The ★ note leading a line, or ''. */
const noteOf = (line: string): string => {
  for (const re of NOTES) {
    const m = line.match(new RegExp(`^${re.source.replace(/\.\+\?/g, '[^.]+?')}`));
    if (m) return m[0];
  }
  return '';
};
const SENTENCES = /(?<=[.!])\s+/;
/** A sentence that is a price: a hero's health or a house. */
const COSTS = copy('hint.costsHouse', { n: 1 }).split(' ')[0]!;
const isPrice = (s: string): boolean => /−\d/.test(s) || s.startsWith(`${COSTS} `);
const MOVE = copy('hint.move', { who: 'X' }).split(' ')[0]!;

interface Tap {
  line: string;
  pinned: boolean;
  step: Step | null;
  picked: string | null;
  cut: string;
}

/** Tap Hint until its pin shows (at most twice), measuring each tap's line. */
async function hintStep(page: Page): Promise<Tap[]> {
  const taps: Tap[] = [];
  for (let n = 0; n < 2; n++) {
    const btn = hintBtn(page);
    if (!(await btn.isVisible()) || !(await btn.isEnabled())) return taps;
    await btn.tap();
    await frames(page);
    await animationsDone(page);
    const line = (
      (await help(page)
        .textContent()
        .catch(() => '')) ?? ''
    ).trim();
    const [act, picked] = (await page.evaluate(() => {
      const b = (window as unknown as Win).__sw.battle!;
      return [b.hinted(), b.selection().unit];
    })) as [Step | null, string | null];
    const pinned =
      !!act && (act.type === 'move' || act.type === 'ability') && (await pin(page).isVisible());
    taps.push({ line, pinned, step: pinned ? act : null, picked, cut: await uncut(page) });
    if (pinned || !act || act.type === 'endTurn') return taps;
  }
  return taps;
}

interface Tally {
  log: string[];
  notes: number;
  priced: number;
  moves: number;
  bad: string[];
}

function judge(tap: Tap, tally: Tally): void {
  const { line } = tap;
  tally.log.push(`${tap.pinned ? '*' : ' '} ${line}${tap.cut ? ` [${tap.cut}]` : ''}`);
  if (tap.cut) tally.bad.push(`cut: ${line} (${tap.cut})`);
  const note = noteOf(line);
  // 3. The ★ note comes with its move: pinned, the move's line after it, its hero picked.
  if (note) {
    tally.notes++;
    if (!tap.pinned) tally.bad.push(`note with no pin: ${line}`);
    if (line.slice(note.length).trim() === '') tally.bad.push(`note with no move: ${line}`);
    if (tap.step && tap.picked !== tap.step.unit)
      tally.bad.push(`note picks ${tap.picked}, move is ${tap.step.unit}: ${line}`);
  }
  if (!tap.pinned) return;
  const body = line.slice(note.length).trim();
  // 1. The gain leads the price: a priced line has a sentence between its step and its price.
  const parts = body.split(SENTENCES);
  const at = parts.findIndex(isPrice);
  if (at >= 0) {
    tally.priced++;
    if (at < 2) tally.bad.push(`price before any gain: ${line}`);
  }
  if (/\bthrough\b/.test(body)) tally.bad.push(`"through": ${line}`);
  // 4. A move line says "Move".
  if (tap.step?.type === 'move') {
    tally.moves++;
    if (!body.startsWith(`${MOVE} `)) tally.bad.push(`move line without "${MOVE}": ${line}`);
  }
}

async function follow(page: Page, turns: number, tally: Tally, tag: string): Promise<void> {
  for (let t = 0; t < turns && (await phase(page)) === 'player'; t++) {
    const turn = await turnOf(page);
    for (let n = 0; n < 8 && (await phase(page)) === 'player'; n++) {
      const taps = await hintStep(page);
      for (const tap of taps) {
        judge(tap, tally);
        if (noteOf(tap.line)) await snap(page, `${tag}-note-T${turn}`);
      }
      const step = taps.at(-1)?.step;
      if (!step) break;
      await page.evaluate(
        (a) => (window as unknown as Win).__sw.battle!.dispatch(a),
        step as Action,
      );
      await idle(page);
      await clearCards(page);
    }
    if ((await phase(page)) !== 'player') break;
    await endTurn(page);
  }
}

async function daily(page: Page, date: string): Promise<void> {
  await seen(page);
  await today(page, date);
  await boot(page, DEV_URL);
  await page.getByTestId('daily').click();
  await page.waitForFunction(
    () => (window as unknown as Win).__sw?.battle?.state().battle?.phase === 'player',
  );
  await clearCards(page);
}

test.describe('portrait 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Daily 12-28: the ★ note comes with its pinned move; gains lead prices', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await daily(page, '2026-12-28');
    const tally: Tally = { log: [], notes: 0, priced: 0, moves: 0, bad: [] };
    await follow(page, 6, tally, 'daily');
    const log = tally.log.join('\n');
    test.info().annotations.push({ type: 'hint37', description: log });
    expect(tally.notes, log).toBeGreaterThan(0);
    expect(tally.bad, log).toEqual([]);
  });

  test('campaign boards: gains lead prices, every move line says Move', async ({ page }) => {
    test.setTimeout(360_000);
    await seen(page);
    const tally: Tally = { log: [], notes: 0, priced: 0, moves: 0, bad: [] };
    for (const [map, seed] of [
      ['sluice', 3],
      ['reedbeds', 5],
      ['the-spit', 2],
    ] as const) {
      await boot(page, `${DEV_URL}?scene=battle&map=${map}&seed=${seed}`);
      await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
      await clearCards(page);
      tally.log.push(`-- ${map} ${seed}`);
      await follow(page, 6, tally, map);
    }
    const log = tally.log.join('\n');
    test.info().annotations.push({ type: 'hint37', description: log });
    expect(tally.moves, log).toBeGreaterThan(0);
    expect(tally.bad, log).toEqual([]);
  });

  test('Hint is live and on top through every own playback; a tap there is held', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await seen(page);
    await boot(page, `${DEV_URL}?scene=battle&map=sluice&seed=3`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    await clearCards(page);
    let frames_ = 0;
    let held = 0;
    const bad: string[] = [];
    for (let t = 0; t < 4 && (await phase(page)) === 'player'; t++) {
      for (let n = 0; n < 6 && (await phase(page)) === 'player'; n++) {
        const step = (await hintStep(page)).at(-1)?.step;
        if (!step) break;
        // Dispatch, then sample the Hint button's centre on every frame of the playback. Every
        // other step is sampled to its end; the rest for their first 300 ms, then Hint is tapped.
        const upTo = held > 0 && n % 2 === 0 ? 6000 : 300;
        const r = await page.evaluate(
          async ([a, upTo]) => {
            const b = (window as unknown as Win).__sw.battle!;
            b.dispatch(a as Action);
            const out: string[] = [];
            let n = 0;
            const frame = () => new Promise((r) => requestAnimationFrame(r));
            // The playback, the ★ stamp and floaters included (the panel's window was 3.6 s after
            // Confirm): sampled while it lasts, up to `upTo` ms.
            const t0 = performance.now();
            while (
              b.busy() &&
              b.state().battle?.phase === 'player' &&
              performance.now() - t0 < upTo
            ) {
              const btn = document.querySelector<HTMLButtonElement>('.sw-ctl__hint');
              if (!btn) break;
              const box = btn.getBoundingClientRect();
              const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
              n++;
              if (btn.disabled) out.push(`off at ${Math.round(performance.now() - t0)} ms`);
              else if (!top || !btn.contains(top))
                out.push(
                  `covered by ${top?.className || top?.tagName} at ${Math.round(performance.now() - t0)} ms`,
                );
              await frame();
            }
            return { n, out, busy: b.busy(), asked: b.hintTimes().length };
          },
          [step as Action, upTo] as const,
        );
        frames_ += r.n;
        bad.push(...r.out);
        if (r.busy && (await phase(page)) === 'player') {
          // Still playing: a real tap on Hint is held, then shows the Hint once it settles.
          await hintBtn(page).tap();
          held++;
          await idle(page);
          await animationsDone(page);
          if ((await phase(page)) === 'player') {
            const asked = await page.evaluate(
              () => (window as unknown as Win).__sw.battle!.hintTimes().length,
            );
            // At least one: under load the playback can settle before the tap lands, and then the
            // auto step-two Hint and the tap each count (frame-rate dependent, so no exact count).
            expect(asked, 'the held Hint tap showed a hint once it settled').toBeGreaterThan(
              Math.min(r.asked, 49),
            );
            await expect(help(page)).not.toHaveText('');
            await snap(page, `held-T${t}-${n}`);
          }
        }
        await idle(page);
        await clearCards(page);
      }
      if ((await phase(page)) !== 'player') break;
      await endTurn(page);
    }
    expect(bad).toEqual([]);
    expect(frames_).toBeGreaterThan(5);
    expect(held).toBeGreaterThan(0);
  });

  for (const date of ['2026-12-16', '2026-12-31'])
    test(`Daily ${date}: a step that hurts a hero says its gain first`, async ({ page }) => {
      test.setTimeout(180_000);
      await daily(page, date);
      const tally: Tally = { log: [], notes: 0, priced: 0, moves: 0, bad: [] };
      await follow(page, 6, tally, `d${date.slice(5)}`);
      const log = tally.log.join('\n');
      test.info().annotations.push({ type: 'hint37', description: log });
      expect(tally.priced, log).toBeGreaterThan(0);
      expect(tally.bad, log).toEqual([]);
    });
});

test.describe('landscape 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('Daily 12-28: the ★ note and its move fit the read bar', async ({ page }) => {
    test.setTimeout(240_000);
    await daily(page, '2026-12-28');
    const tally: Tally = { log: [], notes: 0, priced: 0, moves: 0, bad: [] };
    await follow(page, 2, tally, 'dailyL');
    const log = tally.log.join('\n');
    test.info().annotations.push({ type: 'hint37', description: log });
    expect(tally.notes, log).toBeGreaterThan(0);
    expect(tally.bad, log).toEqual([]);
  });
});
