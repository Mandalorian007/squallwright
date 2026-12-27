/**
 * Sharing a result (pwa20): the phone's share sheet where there is one, else the clipboard.
 *
 *   shareSheetAvailable()          true on a touch device whose browser has `navigator.share`.
 *                                  Desktop browsers copy instead (a desktop share sheet is a
 *                                  surprise beside a "Copy"-shaped habit, and e2e stays stable).
 *   shareResult({ title, text })   opens the sheet with the text and the game's URL; else copies
 *                                  "text\nURL". Never throws.
 *
 * The words for the buttons and notes are `SHARE_WORDS` (text.json `share.words`).
 */
import { t } from '../content/copy';
import { type CopyOutcome, copyText } from './daily/share';

/**
 * The game's public address: index.html's `og:url` (the one place the absolute Pages URL lives,
 * so the bundle holds no off-origin address: check-dist), else this page's own address.
 */
export function gameUrl(doc: Document | undefined = globalThis.document): string {
  const og = doc?.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content;
  if (og) return og;
  const loc = doc?.location ?? globalThis.location;
  return loc ? `${loc.origin}${loc.pathname}` : '';
}

/** The share button's words when the sheet is used; the copy fallback keeps its own words. */
export const SHARE_WORDS = {
  get share() {
    return t('share.words.share');
  },
  get shared() {
    return t('share.words.shared');
  },
  get copied() {
    return t('share.words.copied');
  },
  get manual() {
    return t('share.words.manual');
  },
} as const;

/** What happened: the sheet took it, the player closed the sheet, or a `copyText` outcome. */
export type ShareOutcome = 'shared' | 'cancelled' | CopyOutcome;

export interface ShareData {
  title: string;
  text: string;
  /** Default: the game's public address (`gameUrl()`). */
  url?: string;
}

/** The browser bits used, injectable for tests. */
export interface ShareEnv {
  share?: ((data: { title?: string; text?: string; url?: string }) => Promise<void>) | null;
  /** True on a touch-first device (`pointer: coarse`). */
  coarse?: boolean;
  copy?: (text: string) => Promise<CopyOutcome>;
}

function browserEnv(): ShareEnv {
  const nav = globalThis.navigator as (Navigator & { share?: unknown }) | undefined;
  const share =
    nav && typeof nav.share === 'function'
      ? (d: { title?: string; text?: string; url?: string }) => nav.share(d)
      : null;
  let coarse = false;
  try {
    coarse = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  } catch {
    coarse = false;
  }
  return { share, coarse };
}

/** Will `shareResult` open the share sheet (rather than copy)? */
export function shareSheetAvailable(env: ShareEnv = browserEnv()): boolean {
  return !!env.share && !!env.coarse;
}

/** The text a copy carries: the result, then the game's address on its own line. */
export function shareCopyText(data: ShareData): string {
  return `${data.text}\n${data.url ?? gameUrl()}`;
}

/** Share a result: the sheet where there is one, else the clipboard. Never throws. */
export async function shareResult(data: ShareData, env?: ShareEnv): Promise<ShareOutcome> {
  const e = { ...browserEnv(), ...env };
  const url = data.url ?? gameUrl();
  if (shareSheetAvailable(e) && e.share) {
    try {
      await e.share({ title: data.title, text: data.text, url });
      return 'shared';
    } catch (err) {
      // Closing the sheet is an answer, not a failure: no copy behind the player's back.
      if ((err as { name?: unknown } | null)?.name === 'AbortError') return 'cancelled';
      // Not allowed here (no user gesture, a policy): fall back to copying.
    }
  }
  const copy = e.copy ?? ((t: string) => copyText(t));
  return copy(shareCopyText({ ...data, url }));
}
