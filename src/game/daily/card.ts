// The Daily Squall's result card (DOM): outcome, the day's numbers, the share text with a Copy
// button, and the streaks. The dev scene shows it, and the battle scene can mount the same card
// over its result screen. Phone-first: 44 px targets, palette colours only; the caller places it
// inside the safe area.

import { PALETTE as P } from '../palette';
import type { DailyResult, Streaks } from './record';
import { type CopyOutcome, copyText, outcomeWords, shareText } from './share';

const CSS = `
.swdc { box-sizing: border-box; width: 100%; max-width: 420px; padding: 14px 16px 16px;
  background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 4px; color: ${P.bone};
  font-family: var(--sw-font-body, sans-serif); pointer-events: auto; }
.swdc__kicker { margin: 0; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
  color: rgba(221, 210, 179, 0.72); }
.swdc__title { margin: 2px 0 10px; font-family: var(--sw-font-display, sans-serif); font-size: 30px;
  line-height: 1; letter-spacing: 0.03em; text-transform: uppercase; color: ${P.whitewash}; }
.swdc__title[data-won='true'] { color: ${P.lamp}; }
.swdc__stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0 0 12px; }
.swdc__stat { background: ${P.deepSea}; border-radius: 3px; padding: 6px 8px; }
.swdc__stat b { display: block; font-family: var(--sw-font-display, sans-serif); font-size: 22px;
  color: ${P.whitewash}; font-weight: 600; }
.swdc__stat span { font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase;
  color: rgba(221, 210, 179, 0.72); }
.swdc__share { margin: 0 0 10px; padding: 8px 10px; background: ${P.deepSea}; border-radius: 3px;
  font: 13px/1.45 var(--sw-font-body, sans-serif); white-space: pre-wrap; user-select: text;
  -webkit-user-select: text; color: ${P.bone}; }
.swdc__row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.swdc button { min-height: 44px; min-width: 44px; padding: 0 18px; font-family: var(--sw-font-display, sans-serif);
  font-size: 17px; letter-spacing: 0.06em; text-transform: uppercase; color: ${P.outline};
  background: ${P.bone}; border: 2px solid ${P.outline}; border-radius: 3px; cursor: pointer; }
.swdc button.swdc__quiet { color: ${P.bone}; background: transparent; border-color: ${P.moss}; }
.swdc__note { font-size: 13px; color: rgba(221, 210, 179, 0.72); }
.swdc__streak { margin: 10px 0 0; font-size: 13px; color: rgba(221, 210, 179, 0.72); }
`;

const STYLE_ID = 'sw-daily-card';

export interface DailyCardOptions {
  result: DailyResult;
  /** Squall number (#1 on the first day). */
  number: number;
  streaks?: Streaks | null;
  /** Attempts on this date, counting this one. */
  attempts?: number;
  /** A second button (e.g. "Title" or "Play again"); omitted when absent. */
  action?: { label: string; run: () => void } | null;
  /** Injected for tests. */
  copy?: (text: string) => Promise<CopyOutcome>;
}

export interface DailyCard {
  el: HTMLElement;
  /** The share text shown. */
  text: string;
  dispose(): void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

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
  const text = shareText(r, opts.number);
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
    `Daily Squall${opts.number >= 1 ? ` #${opts.number}` : ''} · ${r.date}`,
  );
  const title = add(el, 'h2', 'swdc__title', outcomeWords(r));
  title.dataset.won = String(r.won);

  const stats = add(el, 'div', 'swdc__stats');
  const stat = (value: string, label: string) => {
    const s = add(stats, 'div', 'swdc__stat');
    add(s, 'b', '', value);
    add(s, 'span', '', label);
  };
  stat(r.turnLimit > 0 ? `${r.turns}/${r.turnLimit}` : `${r.turns}`, 'Turns');
  stat(`${r.glass}/${r.glassMax}`, 'Glass');
  stat(`${r.housesSaved}/${r.houses}`, 'Houses');

  const share = add(el, 'pre', 'swdc__share', text);
  share.dataset.testid = 'daily-share';

  const row = add(el, 'div', 'swdc__row');
  const copyBtn = add(row, 'button', '', 'Copy');
  copyBtn.type = 'button';
  copyBtn.dataset.testid = 'daily-copy';
  const note = doc.createElement('span');
  note.className = 'swdc__note';
  note.setAttribute('role', 'status');
  let alive = true;
  const copy = opts.copy ?? ((t: string) => copyText(t));
  copyBtn.addEventListener('click', () => {
    void copy(text).then((how) => {
      if (!alive) return;
      if (how === 'manual') {
        note.textContent = 'Select the text to copy it.';
        const range = doc.createRange();
        range.selectNodeContents(share);
        const sel = doc.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      } else {
        note.textContent = 'Copied.';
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

  const st = opts.streaks;
  if (st || (opts.attempts ?? 1) > 1) {
    const bits: string[] = [];
    if (st) bits.push(`Streak: ${plural(st.played, 'day')} played`, `${st.won} won`);
    if ((opts.attempts ?? 1) > 1) bits.push(`best of ${opts.attempts} tries`);
    add(el, 'p', 'swdc__streak', `${bits.join(' · ')}.`);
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
