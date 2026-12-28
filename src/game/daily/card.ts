// The Daily Squall's result card (DOM): outcome, the day's numbers, the share text with a Copy
// button, and the streaks. The dev scene shows it, and the battle scene can mount the same card
// over its result screen. Phone-first: 44 px targets, palette colours only; the caller places it
// inside the safe area. Its words come from `text.daily` (src/content/data/text.json).

import { loadContent } from '../../content';
import { t } from '../../content/copy';
import type { DailyText } from '../../content/types';
import { colourBlind } from '../a11y/cb';
import { HUD } from '../hud-tokens';
import { PALETTE as P } from '../palette';
import {
  SHARE_WORDS,
  type ShareData,
  type ShareOutcome,
  shareResult,
  shareSheetAvailable,
} from '../share';
import { FLAME_CSS, flameSvg } from './flame';
import { type DailyResult, type Streaks, starsOfResult } from './record';
import { type CopyOutcome, shareLegend, shareText } from './share';
import { waitParts } from './streak';

/** The HUD's glass button (ui/carnival `.sw-hb`), from the one token file. */
const GLASS_BTN = 'linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%)';
const GLASS_BTN_SHADOW = `inset 0 0 0 1px ${HUD.rim}, inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 4px 0 rgba(2, 8, 10, 0.75)`;

const CSS = `
.swdc__stars { margin: 0 0 8px; font-size: 32px; line-height: 1; letter-spacing: 4px; color: var(--sc-gold); }
.swdc__stars:has(+ .swdc__miss) { margin-bottom: 4px; }
.swdc__miss { margin: 0 0 10px; font-size: 14px; font-weight: 700; color: rgba(221, 210, 179, 0.85); }
.swdc { box-sizing: border-box; width: 100%; max-width: 420px; padding: 14px 16px 16px;
  background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 4px; color: ${P.bone};
  font-family: var(--sw-font-body, sans-serif); pointer-events: auto; }
.swdc__kicker { margin: 0; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
  color: rgba(221, 210, 179, 0.72); }
.swdc__title { margin: 2px 0 10px; font-family: var(--sw-font-display, sans-serif); font-size: 30px;
  line-height: 1; letter-spacing: 0.03em; text-transform: uppercase; color: ${P.whitewash}; }
.swdc__title[data-won='true'] { color: ${P.lamp}; }
/* fit34: three tiles as wide as their words while there is room; in a narrow card with a long
   label ("CASAS A SALVO" at Larger text) the label wraps and the row never leaves the card. */
.swdc__stats { display: grid; grid-template-columns: repeat(3, minmax(0, auto)); gap: 6px; margin: 0 0 12px; }
.swdc__stat { background: rgba(6, 15, 18, 0.45); border-radius: 10px; padding: 6px 8px; }
.swdc__stat b { display: block; font-family: var(--sw-font-display, sans-serif); font-size: 22px;
  color: ${P.whitewash}; font-weight: 600; }
.swdc__stat span { display: block; font-size: 11px; line-height: 1.2; letter-spacing: 0.06em; text-transform: uppercase;
  overflow-wrap: break-word;
  color: rgba(221, 210, 179, 0.72); }
.swdc__share { margin: 0 0 10px; padding: 8px 10px; background: rgba(6, 15, 18, 0.45); border-radius: 10px;
  font: 13px/1.45 var(--sw-font-body, sans-serif); white-space: pre-wrap; user-select: text;
  -webkit-user-select: text; color: ${P.bone}; }
.swdc__row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
/* hud8 (critic8): storm glass, not cream and moss. Both are second to the screen's one gold
   button (the result's Continue), so both are glass: bone words, a cool rim and a short lip. */
.swdc button { flex: 1 1 0; min-height: 48px; min-width: 44px; padding: 0 14px; margin-bottom: 4px;
  font-family: var(--sw-font-display, sans-serif); font-weight: 800; font-size: 18px; letter-spacing: 0.04em;
  text-transform: uppercase; color: ${HUD.text}; background: ${GLASS_BTN};
  border: 3px solid rgba(6, 15, 18, 0.85); border-radius: 12px; cursor: pointer;
  text-shadow: 0 2px 0 ${HUD.line}; box-shadow: ${GLASS_BTN_SHADOW};
  transition: transform 0.06s ease-out, box-shadow 0.06s ease-out; }
.swdc button:active { transform: translateY(3px);
  box-shadow: inset 0 0 0 1px ${HUD.rim}, 0 1px 0 rgba(2, 8, 10, 0.75); }
.swdc button:focus-visible { outline: 3px solid ${HUD.text}; outline-offset: 2px; }
.swdc__row .swdc__note { flex-basis: 100%; }
.swdc__row .swdc__note:empty { display: none; }
@media (prefers-reduced-motion: reduce) { .swdc button { transition: none; } }
.swdc__note { font-size: 13px; color: rgba(221, 210, 179, 0.72); }
.swdc__streak { margin: 10px 0 0; font-size: 13px; color: rgba(221, 210, 179, 0.72); }
.swdc__legend { margin: -4px 0 10px; font-size: 12px; line-height: 1.35; color: rgba(221, 210, 179, 0.72); }
/* fit34: each entry stays whole on its line, and wraps inside only when the card is narrower
   than the entry (before, a long one ran off the card's side). */
.swdc__legend > span { display: inline-block; max-width: 100%; vertical-align: top; }
/* hook28: "come back tomorrow". The streak, lit, then what is at stake and when. */
.swdc__streak--hook { line-height: 1.4; }
.swdc__keep { display: inline-block; max-width: 100%; }
.swdc__streak--hook > b { display: inline-flex; align-items: center; gap: 5px; margin-right: 6px;
  padding: 2px 9px 2px 6px; border-radius: 999px; background: rgba(6, 15, 18, 0.55);
  box-shadow: inset 0 0 0 1px rgba(255, 200, 61, 0.45); font-size: 14px; font-weight: 800;
  color: var(--sc-gold, ${P.lamp}); white-space: nowrap; }
.swdc__streak--hook > b .sw-flame { font-size: 16px; }
.swdc__streak--hook > strong { color: ${P.bone}; font-weight: 700; }
${FLAME_CSS}`;

const STYLE_ID = 'sw-daily-card';

export interface DailyCardOptions {
  result: DailyResult;
  /** Squall number (#1 on the first day). */
  number: number;
  streaks?: Streaks | null;
  /** Today's best try was a win (default: this result's own outcome). */
  dayWon?: boolean;
  /** Attempts on this date, counting this one. */
  attempts?: number;
  /** A second button (e.g. "Title" or "Play again"); omitted when absent. */
  action?: { label: string; run: () => void } | null;
  /**
   * fix30a (panel23f-a: the card said ★★☆ but not which goal was missed): a line under the stars
   * naming the missed bonus ("Bonus missed: Chain kill"). Absent or null: no line.
   */
  missed?: string | null;
  /** End the closing line with `text.daily.done` (the battle's result card does). */
  done?: boolean;
  /**
   * hook28: the day is played and the streak is alive. The closing line becomes "come back
   * tomorrow": the streak (`days`, 1 or more), what tomorrow makes it, what a missed day costs
   * and how long until the next squall (`msToNext`, from the caller's clock).
   */
  comeback?: { days: number; msToNext: number } | null;
  /** Injected for tests: the clipboard step (the fallback when there is no share sheet). */
  copy?: (text: string) => Promise<CopyOutcome>;
  /** Injected for tests: the whole share step (sheet, else copy). */
  share?: (data: ShareData) => Promise<ShareOutcome>;
  /** Injected for tests: is there a share sheet? (Labels the button Share, else Copy.) */
  sheet?: boolean;
  /** The card's words. Default: `text.daily` from the content pack. */
  words?: DailyText;
}

export interface DailyCard {
  el: HTMLElement;
  /** The share text shown. */
  text: string;
  dispose(): void;
}

const count = (line: string, n: number) => line.replace('{n}', String(n));

/**
 * The card's one closing line: the streak from `text.daily.streak`, the tries when there was
 * more than one, then `text.daily.done` when `done` (what a replay does and when the next squall
 * comes). One message, never two that disagree beside "Play it again" (critic, launch1).
 */
export function streakLine(
  w: DailyText,
  st: Streaks | null | undefined,
  attempts = 1,
  done = false,
  won = true,
): string {
  const bits: string[] = [];
  if (st) {
    // fix23a (panel23 P7: "Day one. Nice start!" under TOWN FELL): a lost day still counts as
    // played (DECISIONS, PD-D: played and won streaks), but the line says it is not won.
    bits.push(
      st.played <= 0
        ? w.streak.none
        : !won
          ? st.played === 1
            ? w.streak.lostOne
            : count(w.streak.lostMany, st.played)
          : st.played === 1
            ? w.streak.one
            : count(w.streak.many, st.played),
    );
    if (st.won >= 2) bits.push(count(w.streak.won, st.won));
  }
  if (attempts > 1)
    bits.push(
      t('share.showingBest', {
        best: w.labels.best.toLowerCase(),
        n: attempts,
        attempts: w.labels.attempts.toLowerCase(),
      }),
    );
  if (done && w.done) bits.push(w.done);
  return bits.join(' ');
}

/** Build the card into `parent`. Adds its style sheet once per document. */
export function mountDailyCard(parent: HTMLElement, opts: DailyCardOptions): DailyCard {
  const doc = parent.ownerDocument;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.append(style);
  }
  const r = opts.result;
  const w = opts.words ?? loadContent().text.daily;
  // focus35: colour-blind mode shares squares told apart by more than red and green.
  const cb = colourBlind();
  const text = shareText(r, opts.number, cb);
  const el = doc.createElement('section');
  el.className = 'swdc';
  el.dataset.testid = 'daily-card';
  const add = <K extends keyof HTMLElementTagNameMap>(
    into: HTMLElement,
    tag: K,
    cls: string,
    content = '',
  ): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (content) e.textContent = content;
    into.append(e);
    return e;
  };

  add(
    el,
    'p',
    'swdc__kicker',
    `${w.title}${opts.number >= 1 ? ` #${opts.number}` : ''} · ${r.date}`,
  );
  const title = add(el, 'h2', 'swdc__title', w.outcomes[r.reason]);
  title.dataset.won = String(r.won);
  // D-032: a won squall's stars, big, under the outcome.
  const got = starsOfResult(r);
  if (got > 0) {
    const st = add(el, 'p', 'swdc__stars', '★'.repeat(got) + '☆'.repeat(3 - got));
    st.dataset.testid = 'daily-stars';
    st.dataset.stars = String(got);
    st.setAttribute('aria-label', t('words.stars.aria', { n: got }));
    if (opts.missed && got < 3) {
      const miss = add(el, 'p', 'swdc__miss', opts.missed);
      miss.dataset.testid = 'daily-missed';
    }
  }

  const stats = add(el, 'div', 'swdc__stats');
  const stat = (value: string, label: string) => {
    const s = add(stats, 'div', 'swdc__stat');
    add(s, 'b', '', value);
    add(s, 'span', '', label);
  };
  // fix23a: "Turns 5/5" on a loss read like a full, held game; a loss names the turn it fell on.
  if (r.won) stat(r.turnLimit > 0 ? `${r.turns}/${r.turnLimit}` : `${r.turns}`, w.labels.turns);
  else stat(`${r.turns}`, w.labels.lostOn);
  stat(`${r.glass}/${r.glassMax}`, w.labels.glass);
  stat(`${r.housesSaved}/${r.houses}`, w.labels.houses);

  const shareEl = add(el, 'pre', 'swdc__share', text);
  shareEl.dataset.testid = 'daily-share';
  // What the squares mean, each entry kept whole so a narrow card never splits one ("2+ / lost").
  const legend = add(el, 'p', 'swdc__legend');
  legend.dataset.testid = 'daily-legend';
  shareLegend(cb)
    .split(' · ')
    .forEach((part, i) => {
      if (i > 0) legend.append(' · ');
      add(legend, 'span', '', part);
    });

  const row = add(el, 'div', 'swdc__row');
  // pwa20: the phone's share sheet (with the game's address) where there is one, else Copy.
  const sheet = opts.sheet ?? shareSheetAvailable();
  const copyBtn = add(row, 'button', '', sheet ? SHARE_WORDS.share : w.share);
  copyBtn.type = 'button';
  copyBtn.dataset.testid = 'daily-copy';
  copyBtn.dataset.sheet = String(sheet);
  const note = doc.createElement('span');
  note.className = 'swdc__note';
  note.setAttribute('role', 'status');
  let alive = true;
  const share =
    opts.share ?? ((d: ShareData) => shareResult(d, opts.copy ? { copy: opts.copy } : undefined));
  // copy-ok: the game's name before the card's own (translated) title
  const sheetTitle = `Squallwright · ${w.title}${opts.number >= 1 ? ` #${opts.number}` : ''}`;
  copyBtn.addEventListener('click', () => {
    void share({ title: sheetTitle, text }).then((how) => {
      if (!alive || how === 'cancelled') return;
      if (how === 'shared') {
        note.textContent = SHARE_WORDS.shared;
      } else if (how === 'manual') {
        note.textContent = w.manual;
        const range = doc.createRange();
        range.selectNodeContents(shareEl);
        const sel = doc.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      } else {
        note.textContent = w.copied;
      }
    });
  });
  if (opts.action) {
    const act = opts.action;
    const b = add(row, 'button', 'swdc__quiet', act.label);
    b.type = 'button';
    b.addEventListener('click', () => act.run());
  }
  row.append(note);

  // The line follows the day's best try: a later win on the same day makes it a won day.
  const won = opts.dayWon ?? r.won;
  const back = opts.comeback && opts.comeback.days >= 1 ? opts.comeback : null;
  if (back) {
    const p = add(el, 'p', 'swdc__streak swdc__streak--hook');
    p.dataset.testid = 'daily-comeback';
    p.dataset.days = String(back.days);
    p.dataset.state = 'safe';
    const days = t('hook.streak.days', { n: back.days });
    const b = add(p, 'b', '');
    b.dataset.state = 'safe';
    b.append(flameSvg(doc), t('hook.streak.title', { days }));
    add(p, 'strong', '', t('hook.streak.comeBack', { n: back.days + 1 }));
    const tail: string[] = [t('hook.streak.stake')];
    // A lost day still counts as played (PD-D); the line says it is not won (fix23a).
    if (!won) tail.push(t('hook.streak.notWon'));
    else if ((opts.streaks?.won ?? 0) >= 2) tail.push(count(w.streak.won, opts.streaks?.won ?? 0));
    const tries = streakLine(w, null, opts.attempts ?? 1);
    if (tries) tail.push(tries);
    // polish32 (panel23h-b: "Next storm in / 13 h 36 min."): the wait is one phrase, kept on one
    // line where it fits (an inline block wraps inside only when the line is narrower than it).
    p.append(` ${tail[0]} `);
    add(p, 'span', 'swdc__keep', t('hook.streak.nextIn', waitParts(back.msToNext)));
    if (tail.length > 1) p.append(` ${tail.slice(1).join(' ')}`);
  } else {
    const streak = streakLine(w, opts.streaks, opts.attempts ?? 1, opts.done ?? false, won);
    if (streak) add(el, 'p', 'swdc__streak', streak);
  }

  parent.append(el);
  return {
    el,
    text,
    dispose() {
      alive = false;
      el.remove();
    },
  };
}
