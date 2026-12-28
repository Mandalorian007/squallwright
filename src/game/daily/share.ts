// The share text: a short, spoiler-free summary of a squall, Wordle-style. It names no map, no
// tile and no move, only how the day went:
//
//   Squallwright · Daily Squall #1
//   2026-12-15 · Coast held ★★☆
//   Turns 5/5 · Hearts 5/10 · Houses 9/11
//   🟩🟩🟧🟩🟥
//
// D-032: a won squall shows its stars after the outcome. One square per turn (SHARE_LEGEND):
// 🟩 no heart lost, 🟧 one, 🟥 two or more, ⬛ a turn never reached. The hearts left are a number
// on the line above (a second row of squares for it
// read as an unexplained black bar on a lost day: critic, launch1). Always under 200 characters
// (UTF-16 units, the strictest count). Copying is local: no network.

import { t } from '../../content/copy';
import { type DailyResult, starsOfResult } from './record';

export const SHARE_MAX = 200;

/** What the squares mean, for the card under the share text (never part of the copied text). */
export const SHARE_LEGEND = t('share.legend');

/**
 * focus35 (panel23j-b: under deuteranopia 🟩🟧🟥 read as one colour, colour-blind mode or not).
 * With colour-blind mode on, the row uses squares that differ in hue and brightness for every
 * common kind of colour blindness: 🟦 dark blue, 🟨 bright yellow, 🟥 mid red. Still plain text.
 */
const SQUARES = { none: '🟩', one: '🟧', more: '🟥' } as const;
const SQUARES_CB = { none: '🟦', one: '🟨', more: '🟥' } as const;

/** The legend for the squares in force. */
export function shareLegend(cb = false): string {
  return cb ? t('share.legendCb') : SHARE_LEGEND;
}

/** The outcome in two or three words. */
export function outcomeWords(r: Pick<DailyResult, 'won' | 'reason'>): string {
  if (r.won) {
    if (r.reason === 'shoreCleared') return t('share.outcome.shoreCleared');
    return r.reason === 'survived' ? t('share.outcome.survived') : t('share.outcome.stormBroken');
  }
  return r.reason === 'glassEmpty' ? t('share.outcome.glassEmpty') : t('share.outcome.wrightsFell');
}

export function turnRow(
  r: Pick<DailyResult, 'turnLoss' | 'turnLimit' | 'turns'>,
  cb = false,
): string {
  const n = Math.min(Math.max(r.turnLimit, r.turns), 8);
  const q = cb ? SQUARES_CB : SQUARES;
  let s = '';
  for (let i = 0; i < n; i++) {
    const lost = r.turnLoss[i];
    s +=
      i >= r.turns || lost === undefined ? '⬛' : lost === 0 ? q.none : lost === 1 ? q.one : q.more;
  }
  return s;
}

/** The storm-glass at the end as squares. Kept for callers; not in the share text any more. */
export function glassRow(r: Pick<DailyResult, 'glass' | 'glassMax'>): string {
  const max = Math.min(r.glassMax, 10);
  const left = Math.max(0, Math.min(r.glass, max));
  return '🟨'.repeat(left) + '⬛'.repeat(max - left);
}

/**
 * The share text for a squall's result. `number` is the squall number (#1 on the first day);
 * `cb`, colour-blind mode, picks the colour-blind squares.
 */
export function shareText(r: DailyResult, number: number, cb = false): string {
  const title = number >= 1 ? t('share.title', { n: number }) : t('share.titlePlain');
  const turns = r.turnLimit > 0 ? `${r.turns}/${r.turnLimit}` : `${r.turns}`;
  const stars = starsOfResult(r);
  const text = [
    title,
    `${r.date} · ${outcomeWords(r)}${stars > 0 ? ` ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : ''}`,
    t('share.stats', {
      turns,
      glass: r.glass,
      glassMax: r.glassMax,
      saved: r.housesSaved,
      houses: r.houses,
    }),
    turnRow(r, cb),
  ].join('\n');
  return text.length <= SHARE_MAX ? text : text.slice(0, SHARE_MAX);
}

/** What `copyText` managed. 'manual': nothing worked, so show the text for the player to copy. */
export type CopyOutcome = 'copied' | 'fallback' | 'manual';

/** The browser bits `copyText` uses, injectable for tests. */
export interface CopyEnv {
  clipboard?: { writeText(text: string): Promise<void> } | null;
  document?: Document | null;
}

/**
 * Copy text to the clipboard: `navigator.clipboard` first, then a hidden textarea and
 * `execCommand('copy')` (older browsers, or no secure context). Never throws.
 */
export async function copyText(text: string, env?: CopyEnv): Promise<CopyOutcome> {
  const clip = env ? env.clipboard : globalThis.navigator?.clipboard;
  const doc = env ? env.document : globalThis.document;
  if (clip) {
    try {
      await clip.writeText(text);
      return 'copied';
    } catch {
      // Denied or unavailable: fall through.
    }
  }
  if (doc?.body) {
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    doc.body.append(ta);
    try {
      ta.select();
      if (doc.execCommand('copy')) return 'fallback';
    } catch {
      // execCommand can throw in some browsers.
    } finally {
      ta.remove();
    }
  }
  return 'manual';
}
