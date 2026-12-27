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
import { t } from '../../content/copy';
import { GLASS_BG_SOLID, GLASS_SHADOW, GOLD_BG, HUD as H } from '../hud-tokens';
import { familyOf, inAppBrowser, lostCopy, noGpuCopy, RELIGHTING, type ScreenCopy } from './copy';

const SOFT = H.soft;
const STYLE_ID = 'sw-fallback-style';

/**
 * The casual card (D-032; harden5 P2.6) in wave 7's "Stormlit" colour: a storm sky behind a
 * storm-glass panel with a 14 px radius, bone words, the lantern-gold primary button with a lip,
 * and the visitor's own platform first and brightest. `.engine-msg.sw-fallback` outranks the older
 * night-palette restyle in game/styles.ts, which stays for any engine screen shown without it.
 */
const F = '#app .engine-msg.sw-fallback';
const CSS = `
${F} {
  padding: max(12px, var(--sw-safe-top, 0px)) max(12px, var(--sw-safe-right, 0px))
    max(12px, var(--sw-safe-bottom, 0px)) max(12px, var(--sw-safe-left, 0px));
  overflow-y: auto;
  -webkit-user-select: text;
  user-select: text;
  touch-action: pan-y;
  background: radial-gradient(ellipse at 50% 30%, #2a4a52 0%, #0f1d24 72%);
  color: ${H.text};
  /* A card taller than the screen (phone landscape) scrolls from its top, never clipped above. */
  align-items: flex-start;
}
${F} .engine-msg__card {
  max-width: 560px;
  margin: auto;
  background-color: ${H.panel};
  background-image: ${GLASS_BG_SOLID};
  border: 3px solid ${H.line};
  border-radius: 14px;
  box-shadow: ${GLASS_SHADOW}, 0 18px 48px rgba(0, 0, 0, 0.45);
}
${F} .engine-msg__eyebrow { color: ${H.gold}; letter-spacing: 0.14em; }
${F} .engine-msg__heading { color: ${H.text}; font-weight: 900; text-shadow: 0 2px 0 ${H.line}; }
${F} .engine-msg__body { color: ${H.text}; }
${F} .engine-msg__body + .engine-msg__body { color: ${SOFT}; }
${F} .engine-msg__small { color: ${SOFT}; opacity: 0.8; }
${F} .engine-msg__list { padding-left: 1.1em; }
${F} .engine-msg__list li { color: ${SOFT}; }
${F} .engine-msg__list li:first-child { color: ${H.text}; font-weight: 600; }
${F} .engine-msg__list li::marker { color: ${H.gold}; }
${F} .engine-msg__actions { flex-wrap: wrap; gap: 12px; }
${F} .engine-msg__btn {
  min-width: 132px;
  min-height: 48px;
  padding: 0 20px;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  touch-action: manipulation;
  color: ${H.ink};
  background: ${GOLD_BG};
  border: 3px solid ${H.line};
  border-radius: 12px;
  box-shadow: 0 4px 0 ${H.goldLo}, 0 6px 0 ${H.line};
  transition: transform 80ms ease-out, box-shadow 80ms ease-out;
}
${F} .engine-msg__btn:active { transform: translateY(3px); box-shadow: 0 1px 0 ${H.goldLo}, 0 3px 0 ${H.line}; }
${F} .engine-msg__btn:focus-visible { outline: 3px solid ${H.text}; outline-offset: 3px; }
${F} .engine-msg__btn.sw-fallback__quiet {
  color: ${H.text};
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.96) 0%, rgba(28, 46, 51, 0.96) 100%);
  box-shadow: inset 0 0 0 1px ${H.rim}, 0 4px 0 rgba(2, 8, 10, 0.75), 0 6px 0 ${H.line};
}
@media (max-height: 520px) {
  ${F} .engine-msg__card { padding: 14px 20px; }
  ${F} .engine-msg__heading { font-size: 24px; margin-bottom: 6px; }
  ${F} .engine-msg__body, ${F} .engine-msg__list { font-size: 15px; line-height: 1.4; margin-bottom: 6px; }
  ${F} .engine-msg__actions { margin-top: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  ${F} .engine-msg__btn { transition: none; }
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
    say(t('boot.linkCopied'));
  } catch {
    // No clipboard here (an in-app browser, an old WebView): show the link to copy by hand.
    say(t('boot.copyFailed'));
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
    { label: t('boot.tryAgain'), onClick: reload },
    { label: t('boot.copyLink'), quiet: true, onClick: (b) => void copyLink(b) },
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
  return showScreen(root, 'lost', lostCopy(opts.detail), [
    { label: t('crash.reload'), onClick: reload },
  ]);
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
