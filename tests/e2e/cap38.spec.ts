/**
 * cap38: what a Spanish player met on an iPhone.
 *
 *  1. Undo and Restart showed bare icons (↶ ↻; ↻ read as "redo"). Wherever a short word fits they
 *     wear one: their full words, or the icon over a short word ("Atrás", "Repetir"); upright,
 *     Undo and Hint wear theirs under the icon. 12 px or more, one line, never cut, 44 px targets,
 *     nothing over another control. Portrait 360x640 and 390x844, landscape 667x375 and 844x390,
 *     English and Spanish, Larger text off and on.
 *  2. The spawn label on the board broke "AHOGADO / S" at 667x375. Its words wrap only at spaces,
 *     and the page's layout report (`__swOverflows`) now checks the board's badges too.
 *
 * No hub contact: the stubbed dev build only. Screenshots go to CAP38_SHOTS when set.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { animationsDone, boot, DEV_URL, frames } from './helpers';

interface Probe {
  state(): GameState;
  legal(): Action[];
  dispatch(action: Action): unknown;
  busy(): boolean;
  skip(): void;
}
interface Win {
  __sw: { battle: Probe | null };
  __swOverflows(): unknown[];
}

const SHOTS = process.env.CAP38_SHOTS;

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await animationsDone(page);
  await frames(page);
  await frames(page);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Win).__swOverflows().map(String));

/** Start, through the set-out screens and any story card, to a turn to play. */
async function intoBattle(page: Page): Promise<void> {
  await page.getByTestId('start').click();
  for (let k = 0; k < 60; k++) {
    if (await page.evaluate(() => (window as unknown as Win).__sw?.battle != null)) break;
    for (const id of ['run-region-reedwater', 'run-set-out', 'story-skip']) {
      const x = page.getByTestId(id);
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw?.battle;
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
  await settled(page);
}

/** Open on the title in `lang`, with the text size already chosen (as a returning player). */
async function open(page: Page, lang: string, text: 'normal' | 'larger'): Promise<void> {
  await page.addInitScript((text) => {
    if (sessionStorage.getItem('cap38')) return;
    sessionStorage.setItem('cap38', '1');
    localStorage.setItem(
      'thunderclap:squallwright:settings',
      JSON.stringify({ v: 1, t: 0, d: { text, motion: 'auto', haptics: true } }),
    );
  }, text);
  await boot(page, `${DEV_URL}?lang=${lang}`);
}

/** Undo, Restart and Hint as shown: what each wears and where it sits. */
const controls = (page: Page) =>
  page.evaluate(() => {
    const shown = (e: Element | null): e is HTMLElement =>
      !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
    return [...document.querySelectorAll<HTMLElement>('.sw-ctl .sw-hb')]
      .filter((b) => shown(b))
      .map((b) => {
        const r = b.getBoundingClientRect();
        const words = [b.querySelector('.sw-ctl__lines'), b.querySelector('.sw-ctl__cap')].filter(
          shown,
        );
        // What a tap on its middle lands on (a switched-off one lets it through to its row).
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const row = b.parentElement;
        return {
          name: b.getAttribute('aria-label') ?? '',
          act: b.dataset.act ?? (b.classList.contains('sw-ctl__hint') ? 'hint' : 'undo'),
          fit: b.dataset.fit ?? '',
          text: words.map((w) => w.textContent?.trim() ?? '').join(' '),
          px: words.map((w) => Number.parseFloat(getComputedStyle(w).fontSize)),
          cut: words.some((w) => w.scrollWidth > w.clientWidth + 0.5),
          spill: b.scrollWidth > b.clientWidth + 0.5 || b.scrollHeight > b.clientHeight + 0.5,
          w: r.width,
          h: r.height,
          box: { l: r.left, t: r.top, r: r.right, b: r.bottom },
          onTop: !!hit && (b.contains(hit) || ((b as HTMLButtonElement).disabled && hit === row)),
        };
      });
  });

type Ctl = Awaited<ReturnType<typeof controls>>[number];
const overlap = (a: Ctl, b: Ctl): boolean =>
  a.box.l < b.box.r - 0.5 &&
  b.box.l < a.box.r - 0.5 &&
  a.box.t < b.box.b - 0.5 &&
  b.box.t < a.box.b - 0.5;

const VIEWPORTS = [
  [360, 640],
  [390, 844],
  [667, 375],
  [844, 390],
] as const;

for (const [w, h] of VIEWPORTS) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    for (const lang of ['en', 'es'] as const) {
      for (const text of ['normal', 'larger'] as const) {
        test(`${lang}, ${text} text: Undo and Restart wear a word, whole and clear`, async ({
          page,
        }) => {
          test.setTimeout(120_000);
          const what = `${w}x${h} ${lang} ${text}`;
          await open(page, lang, text);
          await intoBattle(page);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}x${h}-${lang}-${text}.png` });
          const ctl = await controls(page);
          const undo = ctl.find((c) => c.act === 'undo');
          const restart = ctl.find((c) => c.act === 'restart');
          expect(undo, `${what}: Undo shown`).toBeTruthy();
          // Upright, Restart lives in the pause sheet; on its side it sits by Undo.
          expect(!!restart, what).toBe(w > h);
          for (const c of ctl) {
            // Each wears a word wherever one fits: at these sizes, always.
            expect(c.text, `${what}: ${c.name} has a visible word`).not.toBe('');
            expect(c.fit, `${what}: ${c.name} not an icon alone`).not.toBe('icon');
            for (const px of c.px) expect(px, `${what}: ${c.name}`).toBeGreaterThanOrEqual(11.95);
            expect(c.cut, `${what}: ${c.name} word cut`).toBe(false);
            expect(c.spill, `${what}: ${c.name} spills`).toBe(false);
            expect(c.w, `${what}: ${c.name} width`).toBeGreaterThanOrEqual(44);
            expect(c.h, `${what}: ${c.name} height`).toBeGreaterThanOrEqual(44);
            expect(c.onTop, `${what}: ${c.name} under something`).toBe(true);
            expect(c.box.l, what).toBeGreaterThanOrEqual(0);
            expect(c.box.r, what).toBeLessThanOrEqual(w);
            expect(c.box.b, what).toBeLessThanOrEqual(h);
            for (const o of ctl)
              if (o !== c) expect(overlap(c, o), `${what}: ${c.name}`).toBe(false);
          }
          if (lang === 'es') {
            expect(undo!.text, what).not.toMatch(/\bUndo\b/);
            if (w === 667) {
              // The case the player met: the short words under the icons.
              expect(undo!.text, what).toBe('Atrás');
              expect(restart!.text, what).toBe('Repetir');
            }
          }
          expect(await overflows(page), what).toEqual([]);
        });
      }
    }
  });
}

test.describe('667x375 Spanish: the spawn label', () => {
  test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });

  test('"Ahogados" stays whole on one line; the layout report sees a broken board word', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await open(page, 'es', 'larger');
    await intoBattle(page);
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sw-bdg--spawn:not([hidden])')].map((el) => {
        const spans = [...el.querySelectorAll<HTMLElement>(':scope > span')];
        const first = spans[0]!;
        const range = document.createRange();
        range.selectNodeContents(first);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const scale = el.getBoundingClientRect().height / el.offsetHeight;
        return {
          word: first.textContent,
          lines: new Set(rects.map((r) => Math.round(r.top))).size,
          fits: spans.every((s) => s.scrollWidth <= s.clientWidth + 0.5),
          px: Number.parseFloat(getComputedStyle(first).fontSize) * scale,
          base: 17 * scale,
        };
      }),
    );
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) {
      expect(l.word).toBe('Ahogados');
      expect(l.lines, 'Ahogados on one line').toBe(1);
      expect(l.fits).toBe(true);
      // Shrunk at most a little to fit: as readable as the English "Drowned" at this zoom.
      expect(l.px).toBeGreaterThanOrEqual(l.base * 0.9);
    }
    expect(await overflows(page)).toEqual([]);

    // The report sees a board word cut in two: the old break-anywhere label, in a narrow box.
    const old = await page.evaluate(() => {
      const st = document.createElement('style');
      st.textContent =
        '.sw-bdg--spawn span { overflow-wrap: anywhere !important; max-width: 50% !important; font-size: 17px !important; }';
      document.head.append(st);
      const out = (window as unknown as Win).__swOverflows().map(String);
      st.remove();
      return out;
    });
    expect(old.some((o) => o.startsWith('span: breaks "') || /sw-bdg/.test(o))).toBe(true);
  });
});
