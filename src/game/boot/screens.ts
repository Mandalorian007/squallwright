/**
 * The fallback screens: no WebGPU, the device being rebuilt, and the device gone for good.
 *
 * They are the engine's message screen (`showMessageScreen`, `.engine-msg`) with the game's
 * words, so the palette restyle in game/styles.ts applies, and the engine's crash card stays
 * quiet while one is up (it never stacks a second card on a fatal screen). This module adds a
 * small sheet of its own (`.sw-fallback`): the visitor's platform first and brightest, a
 * secondary button, and safe-area padding.
 *
 * Every screen replaces any engine screen already in the root, and marks the root's
 * `data-scene` (`unsupported`, `relighting`, `lost`) for the tests.
 */
import { showMessageScreen } from '@thunderclap-engine/engine/platform';
import { PALETTE as P } from '../palette';
import { familyOf, inAppBrowser, lostCopy, noGpuCopy, RELIGHTING, type ScreenCopy } from './copy';

const MUTED = 'rgba(221, 210, 179, 0.72)';
const STYLE_ID = 'sw-fallback-style';

const CSS = `
#app .sw-fallback {
  padding: max(12px, var(--sw-safe-top, 0px)) max(12px, var(--sw-safe-right, 0px))
    max(12px, var(--sw-safe-bottom, 0px)) max(12px, var(--sw-safe-left, 0px));
  overflow-y: auto;
  -webkit-user-select: text;
  user-select: text;
  touch-action: pan-y;
}
#app .sw-fallback .engine-msg__card { max-width: 600px; }
#app .sw-fallback .engine-msg__body { color: ${P.bone}; }
#app .sw-fallback .engine-msg__list { padding-left: 1.1em; }
#app .sw-fallback .engine-msg__list li { color: ${MUTED}; }
#app .sw-fallback .engine-msg__list li:first-child { color: ${P.whitewash}; font-weight: 600; }
#app .sw-fallback .engine-msg__list li::marker { color: ${P.lamp}; }
#app .sw-fallback .engine-msg__actions { flex-wrap: wrap; }
#app .sw-fallback .engine-msg__btn {
  min-width: 132px;
  padding: 0 20px;
  font-size: 18px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  touch-action: manipulation;
}
#app .sw-fallback .engine-msg__btn.sw-fallback__quiet {
  color: ${P.bone};
  background: transparent;
  border-color: ${P.moss};
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

export interface ScreenAction {
  label: string;
  onClick: (button: HTMLButtonElement) => void;
  /** The secondary look (outlined, not lamp-filled). */
  quiet?: boolean;
}

/** Remove whatever engine or fallback screen is up in `root`. */
export function clearScreens(root: HTMLElement): void {
  for (const el of root.querySelectorAll('.engine-msg')) el.remove();
}

/** Show `copy` over `root`, replacing any screen already there. Returns the screen's element. */
export function showScreen(
  root: HTMLElement,
  scene: string,
  copy: ScreenCopy,
  actions: ScreenAction[] = [],
): HTMLElement {
  const doc = root.ownerDocument;
  ensureStyle(doc);
  clearScreens(root);
  // The boot shell (index.html) must not sit over the screen.
  doc.getElementById('sw-boot')?.remove();
  showMessageScreen(root, {
    eyebrow: 'Squallwright',
    heading: copy.heading,
    body: copy.body,
    list: copy.list,
    footer: copy.footer,
    // Wired below, where each handler gets its own button.
    actions: actions.map((a) => ({ label: a.label, onClick: () => undefined })),
  });
  const all = root.querySelectorAll<HTMLElement>('.engine-msg');
  const wrap = all[all.length - 1] as HTMLElement;
  wrap.classList.add('sw-fallback');
  wrap.dataset.fallback = scene;
  const buttons = wrap.querySelectorAll<HTMLButtonElement>('.engine-msg__btn');
  actions.forEach((a, i) => {
    const b = buttons[i];
    if (!b) return;
    if (a.quiet) b.classList.add('sw-fallback__quiet');
    b.addEventListener('click', () => a.onClick(b));
  });
  root.dataset.scene = scene;
  return wrap;
}

/** Copy the page's link, so the player can open it in a browser that works. */
async function copyLink(button: HTMLButtonElement): Promise<void> {
  const say = (text: string) => {
    button.textContent = text;
  };
  try {
    await navigator.clipboard.writeText(location.href);
    say('Link copied');
  } catch {
    // No clipboard here (an in-app browser, an old WebView): show the link to copy by hand.
    say('Copy failed');
    const card = button.closest('.engine-msg__card');
    if (card && !card.querySelector('.sw-fallback__url')) {
      const p = document.createElement('p');
      p.className = 'engine-msg__body engine-msg__small sw-fallback__url';
      p.textContent = location.href;
      card.append(p);
    }
  }
}

/** No WebGPU (no API, no adapter, no device): where the game plays instead. */
export function showNoGpu(root: HTMLElement, opts: { detail?: string; reload?: () => void } = {}) {
  const ua = navigator.userAgent;
  const copy = noGpuCopy(familyOf(ua, navigator.maxTouchPoints ?? 0), {
    inApp: inAppBrowser(ua),
    detail: opts.detail,
  });
  const reload = opts.reload ?? (() => location.reload());
  return showScreen(root, 'unsupported', copy, [
    { label: 'Try again', onClick: reload },
    { label: 'Copy link', quiet: true, onClick: (b) => void copyLink(b) },
  ]);
}

/** The device went: rebuilding by a reload. No buttons; it goes by itself. */
export function showRelighting(root: HTMLElement): HTMLElement {
  return showScreen(root, 'relighting', RELIGHTING);
}

/** The device went again soon after a rebuild. */
export function showLost(
  root: HTMLElement,
  opts: { detail?: string; reload?: () => void } = {},
): HTMLElement {
  const reload = opts.reload ?? (() => location.reload());
  return showScreen(root, 'lost', lostCopy(opts.detail), [{ label: 'Reload', onClick: reload }]);
}

/**
 * The engine's own unsupported screen's "Details:" line (the failure reason, e.g. `no-adapter`),
 * read before it is replaced. Null when it has none (the `?nogpu` route).
 */
export function engineDetail(root: HTMLElement): string | null {
  for (const el of root.querySelectorAll('.engine-msg__small')) {
    const m = /^Details:\s*(.+)$/.exec(el.textContent ?? '');
    if (m?.[1]) return m[1].trim();
  }
  return null;
}
