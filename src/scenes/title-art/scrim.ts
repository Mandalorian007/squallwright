/**
 * The DOM over the canvas and under the title's panels: a scrim that keeps a calm, dark field
 * behind the name, the line and the buttons, and a veil that hides the canvas until the art's
 * first frame is drawn, then fades away. Both are decorative (aria-hidden, no pointer events).
 *
 * The scrim is a soft ellipse of deep sea round the title's column, plus a darker floor in the
 * corners where the small links sit; the diorama shows round it.
 */

const CSS = `
.sw-title-art { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.sw-title-art__scrim { position: absolute; inset: 0;
  background:
    radial-gradient(ellipse 46% 56% at 50% 46%, rgba(12, 24, 25, 0.8) 0%,
      rgba(12, 24, 25, 0.62) 48%, rgba(12, 24, 25, 0) 100%),
    linear-gradient(to top, rgba(12, 24, 25, 0.55), rgba(12, 24, 25, 0) 18%); }
@media (orientation: portrait) {
  .sw-title-art__scrim { background:
    radial-gradient(ellipse 78% 34% at 50% 47%, rgba(12, 24, 25, 0.82) 0%,
      rgba(12, 24, 25, 0.6) 55%, rgba(12, 24, 25, 0) 100%),
    linear-gradient(to top, rgba(12, 24, 25, 0.5), rgba(12, 24, 25, 0) 12%); }
}
/* Storm Carnival (D-032): a bright twilight wash over the art, deep blue at the top to a lilac
   horizon, so the title reads as an evening, not a night; the column keeps a soft navy pool. */
.sw-title-art__scrim { background:
    radial-gradient(ellipse 60% 40% at 50% 50%, rgba(31, 42, 68, 0.55) 0%, rgba(31, 42, 68, 0) 100%),
    linear-gradient(to bottom, rgba(43, 63, 122, 0.85) 0%, rgba(90, 111, 184, 0.55) 45%, rgba(90, 111, 184, 0) 72%),
    linear-gradient(to top, rgba(20, 26, 46, 0.45), rgba(20, 26, 46, 0) 14%); }
@media (orientation: portrait) {
  .sw-title-art__scrim { background:
    radial-gradient(ellipse 85% 26% at 50% 50%, rgba(31, 42, 68, 0.6) 0%, rgba(31, 42, 68, 0) 100%),
    linear-gradient(to bottom, rgba(43, 63, 122, 0.88) 0%, rgba(90, 111, 184, 0.6) 40%, rgba(90, 111, 184, 0) 66%),
    linear-gradient(to top, rgba(20, 26, 46, 0.45), rgba(20, 26, 46, 0) 10%); }
}
.sw-title-art__veil { position: absolute; inset: 0; background: #2b3f7a; opacity: 1;
  transition: opacity 1100ms ease-out; }
.sw-title-art--up .sw-title-art__veil { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .sw-title-art__veil { transition-duration: 300ms; }
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-title-art-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-title-art-style';
  st.textContent = CSS;
  doc.head.append(st);
}

export interface Scrim {
  /** The art has drawn its first frame: fade the veil out. */
  reveal(): void;
  remove(): void;
}

/** Lay the scrim and the veil into `layer` (the overlay's hud layer: under the panels). */
export function mountScrim(layer: HTMLElement): Scrim {
  const doc = layer.ownerDocument;
  ensureStyle(doc);
  const root = doc.createElement('div');
  root.className = 'sw-title-art';
  root.setAttribute('aria-hidden', 'true');
  root.dataset.testid = 'title-art';
  const scrim = doc.createElement('div');
  scrim.className = 'sw-title-art__scrim';
  const veil = doc.createElement('div');
  veil.className = 'sw-title-art__veil';
  root.append(scrim, veil);
  layer.prepend(root);
  return {
    reveal() {
      root.classList.add('sw-title-art--up');
    },
    remove() {
      root.remove();
    },
  };
}
