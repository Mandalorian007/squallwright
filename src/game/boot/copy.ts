/**
 * The words on the fallback screens (the fallback lane). Plain words, sentence case, short.
 *
 * Where WebGPU runs, as of December 2026 (sources in docs/workstreams/fallback.md):
 *   - iPhone and iPad: Safari on iOS / iPadOS 26 and newer.
 *   - Android: Chrome 121+ on Android 12+ with a Qualcomm, ARM (Mali) or Intel GPU; Samsung
 *     Internet 24+ on the same phones. Samsung's own Xclipse GPUs (Exynos Galaxy phones) and some
 *     others are not enabled yet. Firefox for Android has it behind a flag only.
 *   - Computers: Chrome and Edge, Safari 26 on a Mac, Firefox on Windows (141+) and on macOS
 *     (145+ Apple silicon, 147+ all). Firefox on Linux is Nightly only.
 *
 * The visitor's own platform comes first; the others follow so a player can hand the link on.
 */
export type Family = 'ios' | 'android' | 'desktop';

export const WHERE: Record<Family, string> = {
  ios: 'iPhone and iPad: Safari, on iOS 26 or newer.',
  android:
    'Android: Chrome or Samsung Internet, kept up to date, on Android 12 or newer. Firefox and some Galaxy phones can’t run it yet.',
  desktop: 'Computer: Chrome or Edge, Safari 26 or newer on a Mac, or Firefox on Windows.',
};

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
  if (opts.inApp) footer.push('You opened this inside another app. Open the link in your browser.');
  if (opts.detail) footer.push(`Details: ${opts.detail}`);
  return {
    heading: 'Squallwright needs WebGPU',
    body: [
      'This browser didn’t let the game use WebGPU, which it needs to draw the coast. It plays in:',
    ],
    list: [WHERE[family], ...others.map((f) => WHERE[f])],
    footer,
  };
}

/** The device went once and is being rebuilt by a reload. */
export const RELIGHTING: ScreenCopy = {
  heading: 'Relighting the lamps',
  body: ['The graphics stopped for a moment. Your run is saved. Starting again…'],
};

/** The device went again soon after a rebuild: the player decides. */
export function lostCopy(detail?: string): ScreenCopy {
  return {
    heading: 'The lights went out',
    body: [
      'The graphics stopped responding. Your run is saved, and reloading picks up where you left off.',
      'If it keeps happening, close other apps and tabs, then reload.',
    ],
    footer: detail ? [`Details: ${detail}`] : [],
  };
}

/** The "still loading" hint under the boot shell's loading line (index.html mirrors it). */
export const STILL_LOADING =
  'Still loading. A slow connection can take a minute. If nothing happens, update your browser.';
