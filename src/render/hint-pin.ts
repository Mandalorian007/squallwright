/**
 * hero30 (panel23f-a issue 1: "the hint arrow sat under HP plates… Two mis-taps"; on the daily,
 * "Move Hesper to the arrow" showed no arrow: it lay under a "−2" tag): the Hint's end tile wears
 * one pin in the DOM, over the health plates, the peek tags and the board's badges, so the place
 * a hint points at can always be found. The board's own arrow, ring and see-through hero stay
 * (overlays.ts `hintMarks`); the pin is the one part nothing covers.
 *
 * It takes no taps itself: the picker reads a tap on its box as a tap on its tile (polish31).
 * It bobs a little, and stands still under reduced motion. One element, moved by transform:
 * nothing is allocated per frame.
 */
import { onReducedMotion, prefersReducedMotion } from '../game/a11y/motion';

const STYLE_ID = 'sw-hint-pin-style';
/** The pin's box, CSS px: its tip is the bottom centre. */
export const PIN_W = 26;
export const PIN_H = 30;

const CSS = `
.sw-hpin-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 3; }
.sw-hpin { position: absolute; left: 0; top: 0; width: ${PIN_W}px; height: ${PIN_H}px; will-change: transform; }
.sw-hpin[hidden] { display: none; }
.sw-hpin i { position: absolute; inset: 0; animation: sw-hpin-bob 0.9s ease-in-out infinite; }
.sw-hpin i::before, .sw-hpin i::after { content: ''; position: absolute; inset: 0;
  clip-path: polygon(34% 0, 66% 0, 66% 46%, 100% 46%, 50% 100%, 0 46%, 34% 46%); }
.sw-hpin i::before { background: #0f1830; }
.sw-hpin i::after { background: #fff6d6; inset: 3px 4.5px 5px; }
.sw-hpin[data-still] i { animation: none; }
@keyframes sw-hpin-bob { 0%, 100% { transform: translateY(-5px); } 50% { transform: translateY(0); } }
`;

export class HintPin {
  readonly host: HTMLElement;
  private readonly el: HTMLElement;
  private shown = false;
  private x = Number.NaN;
  private y = Number.NaN;
  private readonly off: () => void;

  constructor(parent: HTMLElement) {
    const doc = parent.ownerDocument;
    if (!doc.getElementById(STYLE_ID)) {
      const st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      doc.head.append(st);
    }
    this.host = doc.createElement('div');
    this.host.className = 'sw-hpin-layer';
    this.host.setAttribute('aria-hidden', 'true');
    this.el = doc.createElement('div');
    this.el.className = 'sw-hpin';
    this.el.dataset.testid = 'hint-pin';
    this.el.hidden = true;
    this.el.append(doc.createElement('i'));
    this.host.append(this.el);
    parent.append(this.host);
    this.el.toggleAttribute('data-still', prefersReducedMotion());
    this.off = onReducedMotion((on) => this.el.toggleAttribute('data-still', on));
  }

  /** Point at screen (px, py), CSS px in the layer: the pin's tip rests there. */
  show(px: number, py: number): void {
    const x = Math.round(px - PIN_W / 2);
    const y = Math.round(py - PIN_H);
    if (!this.shown) {
      this.shown = true;
      this.el.hidden = false;
    }
    if (x === this.x && y === this.y) return;
    this.x = x;
    this.y = y;
    this.el.style.transform = `translate(${x}px, ${y}px)`;
  }

  /**
   * polish31: is screen (px, py), CSS px in the layer, on the pin? Its box, the bob above it and
   * a few px of slack: a finger aimed at the pin means the tile it points at.
   */
  hits(px: number, py: number, slack = 6): boolean {
    if (!this.shown) return false;
    return (
      px >= this.x - slack &&
      px <= this.x + PIN_W + slack &&
      py >= this.y - 5 - slack &&
      py <= this.y + PIN_H + slack
    );
  }

  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.el.hidden = true;
  }

  dispose(): void {
    this.off();
    this.host.remove();
  }
}
