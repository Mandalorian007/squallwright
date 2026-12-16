/**
 * "How to play": three or four short cards, one at a time, each a small drawing and a couple of
 * sentences (copy: text.json `howto`). Always reachable: the title's corner and the pause panel
 * open it. Pure DOM; the drawings are inline SVG built here (flat palette fills, nothing glows).
 *
 * `buildHowTo` returns the panel's content; the caller puts it on the panel stack and closes it
 * when `onDone` fires.
 */
import type { HowToText } from '../content/types';
import { PALETTE as P } from '../game/palette';

const SVG_NS = 'http://www.w3.org/2000/svg';

const CSS = `
.sw-howto { font-family: var(--sw-font-body); color: ${P.bone}; display: flex; flex-direction: column;
  gap: 8px; width: min(86vw, 440px); text-align: left; }
.sw-howto__top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.sw-howto__kicker { font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: ${P.lamp}; }
.sw-howto__count { font-size: 13px; color: ${P.bone}; opacity: 0.8; }
.sw-howto__body { display: flex; flex-direction: column; gap: 8px; }
.sw-howto__art { width: 100%; height: auto; max-height: 34vh; background: ${P.deepSea};
  border: 1px solid ${P.slate}; border-radius: 4px; display: block; }
.sw-howto__title { margin: 0; font-family: var(--sw-font-display); font-weight: 900; font-size: 26px;
  line-height: 1; text-transform: uppercase; letter-spacing: 0.02em; color: ${P.whitewash}; }
.sw-howto__text { margin: 0; font-size: 15px; line-height: 1.35; min-height: 2.7em; }
.sw-howto__row { display: flex; gap: 8px; }
.sw-howto__btn { flex: 1 1 0; min-height: 46px; min-width: 44px; padding: 4px 12px; border-radius: 4px;
  font: inherit; font-size: 16px; cursor: pointer; touch-action: manipulation;
  color: ${P.bone}; background: ${P.slate}; border: 1px solid ${P.moss}; }
.sw-howto__btn--main { color: ${P.outline}; background: ${P.bone}; border-color: ${P.bone}; font-weight: 600; }
.sw-howto__btn:disabled { opacity: 0.4; cursor: default; }
.sw-howto__btn:focus-visible { outline: 2px solid ${P.whitewash}; outline-offset: 2px; }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-howto { width: min(88vw, 620px); }
  .sw-howto__body { flex-direction: row; align-items: center; gap: 14px; }
  .sw-howto__art { width: 46%; max-height: 52vh; flex: none; }
  .sw-howto__words { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .sw-howto__title { font-size: 22px; }
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-howto-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-howto-style';
  st.textContent = CSS;
  doc.head.append(st);
}

type Attrs = Record<string, string | number>;

function svg(doc: Document, tag: string, attrs: Attrs, ...kids: SVGElement[]): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

/** One iso tile: a diamond 40 wide and 20 high, centred on (cx, cy). */
function tile(
  doc: Document,
  cx: number,
  cy: number,
  fill: string,
  stroke: string = P.outline,
): SVGElement {
  const pts = `${cx - 20},${cy} ${cx},${cy - 10} ${cx + 20},${cy} ${cx},${cy + 10}`;
  return svg(doc, 'polygon', { points: pts, fill, stroke, 'stroke-width': 1.5 });
}

function house(doc: Document, cx: number, cy: number): SVGElement {
  return svg(
    doc,
    'g',
    {},
    svg(doc, 'rect', { x: cx - 11, y: cy - 18, width: 22, height: 16, fill: P.whitewash }),
    svg(doc, 'polygon', {
      points: `${cx - 14},${cy - 18} ${cx},${cy - 30} ${cx + 14},${cy - 18}`,
      fill: P.slate,
      stroke: P.outline,
      'stroke-width': 1.5,
    }),
    svg(doc, 'rect', { x: cx - 8, y: cy - 13, width: 5, height: 7, fill: P.lamp }),
    svg(doc, 'rect', { x: cx + 3, y: cy - 13, width: 5, height: 7, fill: P.lamp }),
  );
}

/** A Drowned: a dark shell with pale spots. */
function drowned(doc: Document, cx: number, cy: number): SVGElement {
  return svg(
    doc,
    'g',
    {},
    svg(doc, 'ellipse', {
      cx,
      cy: cy - 7,
      rx: 10,
      ry: 8,
      fill: P.outline,
      stroke: P.bone,
      'stroke-width': 1.5,
    }),
    svg(doc, 'circle', { cx: cx - 4, cy: cy - 8, r: 1.6, fill: P.bone }),
    svg(doc, 'circle', { cx: cx + 3, cy: cy - 10, r: 1.6, fill: P.bone }),
  );
}

/** A wright: a cloak and a hat, with a staff. */
function wright(doc: Document, cx: number, cy: number): SVGElement {
  return svg(
    doc,
    'g',
    {},
    svg(doc, 'polygon', {
      points: `${cx - 7},${cy} ${cx},${cy - 22} ${cx + 7},${cy}`,
      fill: P.bone,
      stroke: P.outline,
      'stroke-width': 1.5,
    }),
    svg(doc, 'circle', { cx, cy: cy - 24, r: 4, fill: P.whitewash, stroke: P.outline }),
    svg(doc, 'line', {
      x1: cx + 9,
      y1: cy,
      x2: cx + 9,
      y2: cy - 28,
      stroke: P.bone,
      'stroke-width': 1.5,
    }),
  );
}

/** The strike ring the board draws over what a Drowned will hit. */
function ring(doc: Document, cx: number, cy: number): SVGElement {
  const tick = (x1: number, y1: number, x2: number, y2: number) =>
    svg(doc, 'line', { x1, y1, x2, y2, stroke: P.signal, 'stroke-width': 2.5 });
  return svg(
    doc,
    'g',
    {},
    svg(doc, 'circle', { cx, cy, r: 8, fill: 'none', stroke: P.signal, 'stroke-width': 2.5 }),
    tick(cx, cy - 12, cx, cy - 6),
    tick(cx, cy + 6, cx, cy + 12),
    tick(cx - 12, cy, cx - 6, cy),
    tick(cx + 6, cy, cx + 12, cy),
  );
}

function arrow(doc: Document, x1: number, y1: number, x2: number, y2: number, color: string) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = (d: number) => x2 - 7 * Math.cos(a + d);
  const hy = (d: number) => y2 - 7 * Math.sin(a + d);
  return svg(
    doc,
    'g',
    { stroke: color, 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round' },
    svg(doc, 'line', { x1, y1, x2, y2 }),
    svg(doc, 'polyline', { points: `${hx(0.5)},${hy(0.5)} ${x2},${y2} ${hx(-0.5)},${hy(-0.5)}` }),
  );
}

type Draw = (doc: Document) => SVGElement[];

/** The drawings, in card order. A card past the end reuses the last one. */
const ART: Draw[] = [
  // Guard the houses: two houses, and the storm-glass with one mark gone.
  (d) => [
    tile(d, 60, 62, P.moss),
    tile(d, 100, 62, P.moss),
    tile(d, 80, 72, P.moss),
    house(d, 60, 62),
    house(d, 100, 62),
    wright(d, 80, 74),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
      svg(d, 'rect', {
        x: 34 + i * 14,
        y: 8,
        width: 9,
        height: 10,
        rx: 2,
        fill: i < 6 ? P.rime : 'none',
        stroke: P.rime,
        'stroke-width': 1.5,
      }),
    ),
  ],
  // Read the orange: a Drowned beside a house with the ring on it, and a ground mark.
  (d) => [
    tile(d, 50, 56, P.moss),
    tile(d, 90, 56, P.moss),
    tile(d, 70, 66, P.moss),
    tile(d, 110, 66, P.moss),
    drowned(d, 50, 58),
    house(d, 90, 56),
    ring(d, 90, 18),
    arrow(d, 62, 46, 76, 46, P.signal),
    svg(d, 'ellipse', {
      cx: 110,
      cy: 66,
      rx: 11,
      ry: 5.5,
      fill: 'none',
      stroke: P.signal,
      'stroke-width': 2,
    }),
    svg(d, 'ellipse', { cx: 110, cy: 66, rx: 5, ry: 2.5, fill: P.signal }),
  ],
  // Aim the storm: a wright, two move tiles, and a bolt down a line to a Drowned.
  (d) => [
    tile(d, 40, 60, P.moss),
    tile(d, 60, 50, P.moss, P.whitewash),
    tile(d, 60, 70, P.moss, P.whitewash),
    tile(d, 80, 60, P.slate, P.bone),
    tile(d, 100, 50, P.slate, P.bone),
    tile(d, 120, 40, P.slate, P.bone),
    wright(d, 40, 62),
    drowned(d, 120, 42),
    svg(d, 'polyline', {
      points: '54,40 74,38 70,30 96,24 92,17 112,14',
      fill: 'none',
      stroke: P.charge,
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
    }),
  ],
  // Use the weather: wind pushes a Drowned off the moss and into a chasm.
  (d) => [
    tile(d, 50, 60, P.moss),
    tile(d, 90, 60, P.moss),
    tile(d, 130, 60, P.outline, P.slate),
    drowned(d, 90, 62),
    arrow(d, 104, 50, 124, 50, P.bone),
    ...[26, 36, 46].map((y, i) =>
      svg(d, 'line', {
        x1: 24 + i * 6,
        y1: y,
        x2: 70 + i * 4,
        y2: y,
        stroke: P.bone,
        'stroke-width': 3,
        'stroke-linecap': 'round',
      }),
    ),
  ],
];

export interface HowToHandle {
  /** The panel's content: put it on the panel stack. */
  el: HTMLElement;
  /** Show card `i` (clamped). */
  show(i: number): void;
}

/**
 * Build the cards. `onDone` fires from the last card's button ("Got it") and from "Close".
 */
export function buildHowTo(doc: Document, words: HowToText, onDone: () => void): HowToHandle {
  ensureStyle(doc);
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
    const el = doc.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const root = mk('div', 'sw-howto');
  root.dataset.testid = 'howto';
  const top = mk('div', 'sw-howto__top');
  const count = mk('span', 'sw-howto__count');
  top.append(mk('span', 'sw-howto__kicker', words.title), count);
  const art = svg(doc, 'svg', {
    viewBox: '0 0 160 90',
    class: 'sw-howto__art',
    role: 'img',
    'aria-hidden': 'true',
  });
  const title = mk('h2', 'sw-howto__title');
  const text = mk('p', 'sw-howto__text');
  const wordsBox = mk('div', 'sw-howto__words');
  wordsBox.append(title, text);
  const body = mk('div', 'sw-howto__body');
  body.append(art as unknown as HTMLElement, wordsBox);
  const back = mk('button', 'sw-howto__btn', 'Back');
  back.type = 'button';
  back.dataset.testid = 'howto-back';
  const next = mk('button', 'sw-howto__btn sw-howto__btn--main');
  next.type = 'button';
  next.dataset.testid = 'howto-next';
  const row = mk('div', 'sw-howto__row');
  row.append(back, next);
  root.append(top, body, row);

  const n = words.cards.length;
  let at = 0;
  const show = (i: number) => {
    at = Math.max(0, Math.min(n - 1, i));
    const card = words.cards[at];
    if (!card) return;
    title.textContent = card.title;
    text.textContent = card.text;
    count.textContent = `${at + 1} of ${n}`;
    art.replaceChildren(...(ART[Math.min(at, ART.length - 1)] as Draw)(doc));
    back.textContent = at === 0 ? 'Close' : 'Back';
    next.textContent = at === n - 1 ? 'Got it' : 'Next';
  };
  back.addEventListener('click', () => (at === 0 ? onDone() : show(at - 1)));
  next.addEventListener('click', () => (at === n - 1 ? onDone() : show(at + 1)));
  show(0);
  return { el: root, show };
}

/** The panel stack's push, as much of it as this needs (the engine's `ui.stack`). */
interface StackLike {
  push(opts: {
    content: HTMLElement;
    label: string;
    modal: boolean;
    dismissible: boolean;
    closeOnBackdrop?: boolean;
    className?: string;
    onClose?: () => void;
  }): { close(): void };
}

/** Open "How to play" on the panel stack, over whatever is up. `onClose` fires when it goes. */
export function openHowTo(
  stack: StackLike,
  doc: Document,
  words: HowToText,
  onClose?: () => void,
): void {
  let handle: { close(): void } | null = null;
  const how = buildHowTo(doc, words, () => handle?.close());
  handle = stack.push({
    content: how.el,
    label: words.title,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
    onClose: () => onClose?.(),
  });
}
