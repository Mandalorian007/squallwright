/**
 * The words on the fallback screens (the fallback lane). Plain words, sentence case, short.
 *
 * Where WebGPU runs, as of December 2026 (sources in docs/archive/workstreams/fallback.md):
 *   - iPhone and iPad: Safari on iOS / iPadOS 26 and newer.
 *   - Android: Chrome 121+ on Android 12+ with a Qualcomm, ARM (Mali) or Intel GPU; Samsung
 *     Internet 24+ on the same phones. Samsung's own Xclipse GPUs (Exynos Galaxy phones) and some
 *     others are not enabled yet. Firefox for Android has it behind a flag only.
 *   - Computers: Chrome and Edge, Safari 26 on a Mac, Firefox on Windows (141+) and on macOS
 *     (145+ Apple silicon, 147+ all). Firefox on Linux is Nightly only.
 *
 * The visitor's own platform comes first; the others follow so a player can hand the link on.
 */
import { t } from '../../content/copy';

export type Family = 'ios' | 'android' | 'desktop';

export const WHERE: Record<Family, string> = {
  get ios() {
    return t('boot.where.ios');
  },
  get android() {
    return t('boot.where.android');
  },
  get desktop() {
    return t('boot.where.desktop');
  },
};

/**
 * What to try first on each platform (harden5 P2.6): update, then switch WebGPU on where a
 * setting exists, then Try again.
 */
export const TRY: Record<Family, string> = {
  get ios() {
    return t('boot.try.ios');
  },
  get android() {
    return t('boot.try.android');
  },
  get desktop() {
    return t('boot.try.desktop');
  },
};

/**
 * The failure reason as small print: one "Error:" at most. The engine and the browser each tend
 * to prefix their own ("Error: OperationError: …"), so leading "Error:" prefixes are dropped when
 * a named error follows, and collapsed to one otherwise.
 */
export function cleanDetail(detail: string): string {
  const rest = detail.replace(/^(?:\s*Error:\s*)+/i, '').trim();
  if (rest === detail.trim()) return rest;
  return /^\w*Error\b/.test(rest) ? rest : `Error: ${rest}`;
}

export interface ScreenCopy {
  heading: string;
  body: string[];
  list?: string[];
  footer?: string[];
}

/** The visitor's platform, for advice only (never to gate anything). */
export function familyOf(ua: string, touchPoints: number): Family {
  // iPadOS asks for desktop sites and reports itself as a Mac with touch.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Is this page inside another app's web view (a chat or social app's browser)? */
export function inAppBrowser(ua: string): boolean {
  return /FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|; wv\)|GSA\//.test(ua);
}

/** No WebGPU at all, no adapter, or no device: what works instead. */
export function noGpuCopy(
  family: Family,
  opts: { inApp?: boolean; detail?: string } = {},
): ScreenCopy {
  const others = (['ios', 'android', 'desktop'] as const).filter((f) => f !== family);
  const footer: string[] = [];
  if (opts.inApp) footer.push(t('boot.inApp'));
  if (opts.detail) footer.push(t('boot.details', { detail: cleanDetail(opts.detail) }));
  return {
    heading: t('boot.noGpu.heading'),
    body: [t('boot.noGpu.body'), TRY[family], t('boot.noGpu.playsIn')],
    list: [WHERE[family], ...others.map((f) => WHERE[f])],
    footer,
  };
}

/** The device went once and is being rebuilt by a reload. */
export const RELIGHTING: ScreenCopy = {
  get heading() {
    return t('boot.relighting.heading');
  },
  get body() {
    return [t('boot.relighting.body')];
  },
};

/** The device went again soon after a rebuild: the player decides. */
export function lostCopy(detail?: string): ScreenCopy {
  return {
    heading: t('boot.lost.heading'),
    body: [t('boot.lost.body'), t('boot.lost.advice')],
    footer: detail ? [t('boot.details', { detail: cleanDetail(detail) })] : [],
  };
}

/** The "still loading" hint under the boot shell's loading line (index.html mirrors it). */
export const STILL_LOADING = t('boot.stillLoading');
