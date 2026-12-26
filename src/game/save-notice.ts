/**
 * The gentle note after a save that couldn't be used (crash20). main.ts shows it over the title
 * once, when `takeLostSave` says the run slot was unreadable and a backup was kept. One line, no
 * button to hunt for: it fades by itself, or goes on a tap.
 */
import { GLASS_BG_SOLID, HUD as H } from './hud-tokens';

export const LOST_SAVE_TEXT = 'Your saved run couldn’t be opened, so this is a fresh start.';
export const SHOW_MS = 7000;

const STYLE_ID = 'sw-save-notice-style';
const CSS = `
.sw-save-notice {
  position: absolute;
  /* Centred without a transform, so its width is the screen's, not half of it. */
  left: 0;
  right: 0;
  margin: 0 auto;
  width: fit-content;
  top: max(12px, var(--sw-safe-top, 0px));
  z-index: 20;
  box-sizing: border-box;
  max-width: min(92%, 460px);
  padding: 8px 14px;
  font: 600 15px/1.35 'Instrument Sans', system-ui, sans-serif;
  color: ${H.text};
  text-align: center;
  background-color: ${H.panel};
  background-image: ${GLASS_BG_SOLID};
  border: 2px solid ${H.line};
  border-radius: 12px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
  transition: opacity 400ms ease-out;
  pointer-events: auto;
}
.sw-save-notice[data-leaving='true'] { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .sw-save-notice { transition: none; } }
`;

/** Show the note over `root`. Returns a function that removes it at once. */
export function showLostSaveNotice(
  root: HTMLElement,
  opts: { showMs?: number; setTimer?: (fn: () => void, ms: number) => unknown } = {},
): () => void {
  const doc = root.ownerDocument;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.append(style);
  }
  root.querySelector('.sw-save-notice')?.remove();
  const el = doc.createElement('div');
  el.className = 'sw-save-notice';
  el.setAttribute('role', 'status');
  el.textContent = LOST_SAVE_TEXT;
  const remove = () => el.remove();
  const leave = () => {
    el.dataset.leaving = 'true';
    (opts.setTimer ?? setTimeout)(remove, 450);
  };
  el.addEventListener('click', remove);
  root.append(el);
  (opts.setTimer ?? setTimeout)(leave, opts.showMs ?? SHOW_MS);
  return remove;
}
