/**
 * "How to play": one screen, a short list. Each row is a small icon, a bold few words and one
 * sentence (copy: text.json `howto`, about six cards). Always reachable: the title's corner and
 * the pause panel open it. Pure DOM; the icons are inline SVG built here (flat palette fills,
 * nothing glows). D-032: no paging, so a first-time player reads it in one glance.
 *
 * `buildHowTo` returns the panel's content; the caller puts it on the panel stack and closes it
 * when `onDone` fires ("Got it").
 */
import { t } from '../content/copy';
import type { HowToText } from '../content/types';
import { PALETTE as P } from '../game/palette';
import { TOKENS } from './carnival';

const SVG_NS = 'http://www.w3.org/2000/svg';

const CSS = `
/* The same storm-glass card and lantern-gold button as the pause sheet, on the title too, where
   the HUD's sheet is not loaded (hud5, uxa11y #21; wave 7 colour). */
.tc-panel:has(> .sw-howto), .tc-panel:has(.sw-howto) { ${TOKENS}
  background: var(--sc-glass-solid); border: 3px solid var(--sc-line); border-radius: 20px; color: var(--sc-text);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22),
    inset 0 0 28px rgba(120, 190, 195, 0.1), 0 5px 0 rgba(2, 8, 10, 0.8), 0 18px 40px rgba(0, 0, 0, 0.5); }
.tc-panel-host:has(.sw-howto) .tc-backdrop { background: var(--sc-scrim); }
.sw-howto { ${TOKENS}
  font-family: var(--sw-font-body); color: var(--sc-text); display: flex; flex-direction: column;
  gap: 12px; width: min(88vw, 460px); text-align: left; max-height: 86vh; }
.sw-howto__top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.sw-howto__kicker { margin: 0; font-family: var(--sc-font); font-weight: 900; font-size: 30px;
  line-height: 1; text-transform: uppercase; letter-spacing: 0.02em; color: var(--sc-text);
  text-shadow: 0 3px 0 var(--sc-line); }
.sw-howto__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column;
  gap: 10px; overflow-y: auto; min-height: 0; }
.sw-howto__item { display: flex; align-items: center; gap: 12px; }
.sw-howto__icon { flex: none; width: 48px; height: 48px; background: var(--sc-panel-lo);
  border: 2px solid var(--sc-line); border-radius: 12px; display: block;
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 0 12px rgba(120, 190, 195, 0.1); }
.sw-howto__words { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sw-howto__title { margin: 0; font-family: var(--sc-font); font-size: 20px; font-weight: 800; line-height: 1.1;
  letter-spacing: 0.02em; color: var(--sc-gold); }
.sw-howto__text { margin: 0; font-size: 15px; line-height: 1.3; color: var(--sc-soft); }
.sw-howto__row { display: flex; gap: 8px; padding-bottom: 4px; }
/* a11y23: when the list runs past its box (large text, a short screen) its foot fades and a
   chevron sits over Got it, so the last rows read as more to scroll to, not as missing. */
.sw-howto[data-more] .sw-howto__list { -webkit-mask-image: linear-gradient(#000 calc(100% - 32px), transparent);
  mask-image: linear-gradient(#000 calc(100% - 32px), transparent); }
.sw-howto__more { position: relative; height: 0; margin-top: -12px; pointer-events: none; }
.sw-howto__more::before { content: '\\25BE'; display: none; position: absolute; left: 50%; bottom: -2px;
  transform: translateX(-50%); font-size: 22px; line-height: 1; color: var(--sc-gold);
  text-shadow: 0 2px 0 var(--sc-line); }
.sw-howto[data-more] .sw-howto__more::before { display: block; }
.sw-howto__btn { flex: 1 1 0; min-height: 56px; min-width: 44px; padding: 4px 12px; border-radius: 12px;
  font-family: var(--sc-font); font-weight: 800; font-size: 24px; letter-spacing: 0.02em; cursor: pointer;
  touch-action: manipulation; color: var(--sc-text);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  border: 3px solid var(--sc-line); box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 4px 0 rgba(2, 8, 10, 0.75); }
.sw-howto__btn--main { color: var(--sc-ink); background: var(--sc-gold-bg); box-shadow: var(--sc-gold-shadow); }
.sw-howto__btn:active { transform: translateY(3px); }
.sw-howto__btn:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 3px; }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-howto { width: min(92vw, 760px); gap: 8px; }
  .sw-howto__list { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; }
  .sw-howto__icon { width: 40px; height: 40px; }
  .sw-howto__kicker { font-size: 24px; }
  .sw-howto__title { font-size: 17px; }
  .sw-howto__text { font-size: 14px; }
  .sw-howto__btn { min-height: 48px; font-size: 20px; }
  .sw-howto__more { margin-top: -8px; }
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

/** A rime flake lying on a tile: six arms, squashed to the board's slant. */
function flake(doc: Document, cx: number, cy: number, r: number): SVGElement {
  const g = svg(doc, 'g', {
    stroke: P.rime,
    'stroke-width': 1.5,
    'stroke-linecap': 'round',
    fill: 'none',
  });
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ex = Math.cos(a) * r;
    const ey = Math.sin(a) * r * 0.5;
    g.appendChild(svg(doc, 'line', { x1: cx, y1: cy, x2: cx + ex, y2: cy + ey }));
  }
  return g;
}

/** A squall's mark: a standing charge bolt with a dark edge. */
function bolt(doc: Document, cx: number, cy: number): SVGElement {
  const pts = `${cx + 3},${cy - 20} ${cx - 3},${cy - 10} ${cx + 3},${cy - 10} ${cx - 3},${cy}`;
  const line = (stroke: string, w: number) =>
    svg(doc, 'polyline', {
      points: pts,
      fill: 'none',
      stroke,
      'stroke-width': w,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    });
  return svg(doc, 'g', {}, line(P.outline, 4.5), line(P.charge, 2.2));
}

/** A tile in the wright's move range: slate with a quiet bone hairline. */
function moveTile(doc: Document, cx: number, cy: number): SVGElement {
  const pts = `${cx - 20},${cy} ${cx},${cy - 10} ${cx + 20},${cy} ${cx},${cy + 10}`;
  return svg(
    doc,
    'g',
    {},
    tile(doc, cx, cy, P.slate),
    svg(doc, 'polygon', {
      points: `${cx - 16},${cy} ${cx},${cy - 8} ${cx + 16},${cy} ${cx},${cy + 8}`,
      fill: 'none',
      stroke: P.bone,
      'stroke-opacity': 0.45,
      'stroke-width': 1,
    }),
    svg(doc, 'polygon', { points: pts, fill: 'none', stroke: P.outline, 'stroke-width': 1.5 }),
  );
}

/** The curled arrow of Undo: three quarters of a circle and a head. */
function undo(doc: Document, cx: number, cy: number): SVGElement {
  const r = 9;
  return svg(
    doc,
    'g',
    { fill: 'none', stroke: P.bone, 'stroke-width': 2.5, 'stroke-linecap': 'round' },
    svg(doc, 'path', { d: `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx} ${cy - r}` }),
    svg(doc, 'polyline', {
      points: `${cx - r - 5},${cy - 5} ${cx - r},${cy + 1} ${cx - r + 5},${cy - 5}`,
      'stroke-linejoin': 'round',
    }),
  );
}

/** A five-point star in the result screen's gold, radius `r`. */
function star(doc: Document, cx: number, cy: number, r: number): SVGElement {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + Math.cos(a) * k).toFixed(1)},${(cy + Math.sin(a) * k).toFixed(1)}`);
  }
  return svg(doc, 'polygon', {
    points: pts.join(' '),
    fill: P.gold,
    stroke: P.outline,
    'stroke-width': 1.5,
    'stroke-linejoin': 'round',
  });
}

type Icon = { box: string; draw: (doc: Document) => SVGElement[] };

/** The icons, in card order. A card past the end reuses the last one. */
const ICONS: Icon[] = [
  // Guard the houses: a lit house on its tile.
  { box: '-24 -38 48 48', draw: (d) => [tile(d, 0, 0, P.moss), house(d, 0, 2)] },
  // See every attack: the red strike ring over a house.
  {
    box: '-24 -38 48 48',
    draw: (d) => [tile(d, 0, 0, P.moss), house(d, 0, 2), ring(d, 0, -14)],
  },
  // Move and act: a hero on a lit move tile.
  { box: '-24 -34 48 48', draw: (d) => [moveTile(d, 0, 0), wright(d, 0, 2)] },
  // Push, zap, freeze: a bolt over a rime flake.
  { box: '-24 -28 48 48', draw: (d) => [flake(d, 0, 6, 12), bolt(d, 0, 4)] },
  // Use the weather: wind lines and a push.
  {
    box: '-24 -24 48 48',
    draw: (d) => [
      ...[-10, 0, 10].map((y, i) =>
        svg(d, 'line', {
          x1: -16 + i * 4,
          y1: y,
          x2: 4 + i * 4,
          y2: y,
          stroke: P.bone,
          'stroke-width': 3,
          'stroke-linecap': 'round',
        }),
      ),
      arrow(d, 6, 0, 18, 0, P.charge),
    ],
  },
  // fix25b: Earn three stars: three gold stars, the middle one raised.
  {
    box: '-24 -24 48 48',
    draw: (d) => [star(d, -14, 4, 8), star(d, 14, 4, 8), star(d, 0, -4, 10)],
  },
  // No wrong moves: the Undo arrow.
  { box: '-24 -24 48 48', draw: (d) => [undo(d, 2, 2)] },
];

export interface HowToHandle {
  /** The panel's content: put it on the panel stack. */
  el: HTMLElement;
  /** Scroll card `i` (clamped) into view. Every card is on the one screen. */
  show(i: number): void;
}

/** Build the screen. `onDone` fires from "Got it". */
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
  top.append(mk('h2', 'sw-howto__kicker', words.title));
  const list = mk('ul', 'sw-howto__list');
  const items = words.cards.map((card, i) => {
    const icon = ICONS[Math.min(i, ICONS.length - 1)] as Icon;
    const art = svg(doc, 'svg', {
      viewBox: icon.box,
      class: 'sw-howto__icon',
      'aria-hidden': 'true',
    });
    art.append(...icon.draw(doc));
    const wordsBox = mk('div', 'sw-howto__words');
    wordsBox.append(mk('h3', 'sw-howto__title', card.title), mk('p', 'sw-howto__text', card.text));
    const li = mk('li', 'sw-howto__item');
    li.append(art as unknown as HTMLElement, wordsBox);
    list.append(li);
    return li;
  });
  const next = mk('button', 'sw-howto__btn sw-howto__btn--main', t('menus.howto.gotIt'));
  next.type = 'button';
  next.dataset.testid = 'howto-next';
  next.addEventListener('click', () => onDone());
  const row = mk('div', 'sw-howto__row');
  row.append(next);
  const more = mk('div', 'sw-howto__more');
  more.setAttribute('aria-hidden', 'true');
  root.append(top, list, more, row);
  // a11y23: the scroll cue, on while rows lie below the list's fold.
  const cue = () => {
    const below = list.scrollHeight - list.clientHeight - list.scrollTop > 2;
    if (below) root.dataset.more = '';
    else delete root.dataset.more;
  };
  list.addEventListener('scroll', cue, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(cue).observe(list);
  doc.defaultView?.requestAnimationFrame?.(cue);

  const show = (i: number) => {
    const li = items[Math.max(0, Math.min(items.length - 1, i))];
    li?.scrollIntoView?.({ block: 'nearest' });
  };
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
