/**
 * "How to play": three to five short cards, one at a time, each a small drawing and a couple of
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

/** An upward chevron, `w` wide, its tip at (cx, cy). */
function chevron(doc: Document, cx: number, cy: number, w: number, opacity: number): SVGElement {
  const h = w * 0.45;
  return svg(doc, 'polyline', {
    points: `${cx - w / 2},${cy + h} ${cx},${cy} ${cx + w / 2},${cy + h}`,
    fill: 'none',
    stroke: P.signal,
    'stroke-width': 2.2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    opacity,
  });
}

/** A spawn mark as the board draws it: a small orange plate, chevrons rising out of it. */
function spawn(doc: Document, cx: number, cy: number): SVGElement {
  return svg(
    doc,
    'g',
    {},
    svg(doc, 'rect', {
      x: cx - 9,
      y: cy - 4.5,
      width: 18,
      height: 9,
      fill: P.signal,
      'fill-opacity': 0.18,
      stroke: P.signal,
      'stroke-width': 1.5,
    }),
    chevron(doc, cx, cy - 13, 12, 1),
    chevron(doc, cx, cy - 20, 10, 0.75),
    chevron(doc, cx, cy - 27, 8, 0.45),
  );
}

/** The Anchor's chain lying over a tile it only passes: three links along the lane. */
function links(doc: Document, cx: number, cy: number, deg: number): SVGElement {
  const g = svg(doc, 'g', { transform: `rotate(${deg} ${cx} ${cy})`, opacity: 0.8 });
  for (const k of [-1, 0, 1]) {
    g.appendChild(
      svg(doc, 'ellipse', {
        cx: cx + k * 7,
        cy,
        rx: 4.2,
        ry: 2.2,
        fill: 'none',
        stroke: P.signal,
        'stroke-width': 1.5,
      }),
    );
  }
  return g;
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

/** Corner brackets on a tile: the ability's aim, as on the board. */
function brackets(doc: Document, cx: number, cy: number): SVGElement {
  // The diamond's corners in order (left, top, right, bottom); each gets two short legs
  // running back toward its neighbours.
  const c: [number, number][] = [
    [cx - 17, cy],
    [cx, cy - 8.5],
    [cx + 17, cy],
    [cx, cy + 8.5],
  ];
  const g = svg(doc, 'g', {
    stroke: P.charge,
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    fill: 'none',
  });
  const k = 0.3;
  for (let i = 0; i < 4; i++) {
    const [x, y] = c[i]!;
    const [px, py] = c[(i + 3) % 4]!;
    const [nx, ny] = c[(i + 1) % 4]!;
    const points = `${x + (px - x) * k},${y + (py - y) * k} ${x},${y} ${x + (nx - x) * k},${y + (ny - y) * k}`;
    g.appendChild(svg(doc, 'polyline', { points }));
  }
  return g;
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

/** A tile in the ability's range: moss with a faint charge wash and charge brackets. */
function aimTile(doc: Document, cx: number, cy: number): SVGElement {
  const pts = `${cx - 20},${cy} ${cx},${cy - 10} ${cx + 20},${cy} ${cx},${cy + 10}`;
  return svg(
    doc,
    'g',
    {},
    tile(doc, cx, cy, P.moss),
    svg(doc, 'polygon', { points: pts, fill: P.charge, 'fill-opacity': 0.12 }),
    brackets(doc, cx, cy),
  );
}

/** The selected wright's mark: a bone ring under its feet and a thin frame on its tile. */
function selected(doc: Document, cx: number, cy: number): SVGElement {
  return svg(
    doc,
    'g',
    { fill: 'none', stroke: P.bone },
    svg(doc, 'polygon', {
      points: `${cx - 17},${cy} ${cx},${cy - 8.5} ${cx + 17},${cy} ${cx},${cy + 8.5}`,
      'stroke-opacity': 0.5,
      'stroke-width': 1,
    }),
    svg(doc, 'ellipse', { cx, cy, rx: 11, ry: 5.5, 'stroke-width': 1.8, 'stroke-opacity': 0.9 }),
  );
}

/** A damage number over a target, in charge with a dark edge ("-2"). */
function damage(doc: Document, cx: number, cy: number, text: string): SVGElement {
  const t = (fill: string, extra: Attrs) => {
    const el = svg(doc, 'text', {
      x: cx,
      y: cy,
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': 900,
      'font-family': 'var(--sw-font-display)',
      fill,
      ...extra,
    });
    el.textContent = text;
    return el;
  };
  return svg(
    doc,
    'g',
    {},
    t(P.outline, { stroke: P.outline, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    t(P.charge, {}),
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
  // Read the orange: a Drowned throws down a lane (the chain over the tile it passes) at a
  // house with the ring over its roof; off to the side, a spawn plate with rising chevrons.
  (d) => [
    tile(d, 30, 46, P.moss),
    tile(d, 50, 36, P.moss),
    tile(d, 50, 56, P.moss),
    tile(d, 70, 46, P.moss),
    tile(d, 70, 66, P.moss),
    tile(d, 90, 56, P.moss),
    tile(d, 110, 66, P.moss),
    tile(d, 130, 56, P.moss),
    tile(d, 110, 46, P.moss),
    drowned(d, 30, 48),
    links(d, 50, 56, 26.6),
    house(d, 70, 66),
    ring(d, 70, 24),
    spawn(d, 120, 62),
  ],
  // Aim the storm: the selected wright (ring and frame), two move tiles in slate, three aimed
  // tiles with charge brackets, and a bolt down the line to a Drowned that will take 2.
  (d) => [
    tile(d, 40, 60, P.moss),
    moveTile(d, 60, 50),
    moveTile(d, 60, 70),
    aimTile(d, 80, 60),
    aimTile(d, 100, 50),
    aimTile(d, 120, 40),
    selected(d, 40, 60),
    wright(d, 40, 62),
    drowned(d, 120, 42),
    svg(d, 'polyline', {
      points: '54,40 74,38 70,30 96,24 92,17 108,20',
      fill: 'none',
      stroke: P.charge,
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
    }),
    damage(d, 136, 24, '-2'),
  ],
  // Use the weather: wind pushes a Drowned off the moss and into a chasm. Frost lies as rime
  // flakes and a squall stands as a bolt on the tile it will strike.
  (d) => [
    tile(d, 30, 62, P.moss),
    tile(d, 50, 72, P.moss),
    tile(d, 70, 62, P.moss),
    tile(d, 90, 52, P.moss),
    tile(d, 110, 62, P.outline, P.slate),
    flake(d, 50, 72, 8),
    flake(d, 30, 62, 8),
    bolt(d, 90, 50),
    drowned(d, 70, 64),
    arrow(d, 82, 64, 104, 64, P.bone),
    ...[26, 36, 46].map((y, i) =>
      svg(d, 'line', {
        x1: 10 + i * 6,
        y1: y,
        x2: 56 + i * 4,
        y2: y,
        stroke: P.bone,
        'stroke-width': 3,
        'stroke-linecap': 'round',
      }),
    ),
  ],
  // Freeze, push, shatter: a wright's wind slides a frozen Drowned (rime flake) along a row into
  // another Drowned. The bump shatters the frozen one (-4: 2 + 2) and hurts the other (-2).
  (d) => [
    tile(d, 20, 72, P.moss),
    tile(d, 40, 62, P.moss),
    tile(d, 60, 52, P.moss),
    tile(d, 80, 42, P.moss),
    tile(d, 100, 32, P.moss),
    wright(d, 20, 74),
    ...[0, 1].map((i) =>
      svg(d, 'line', {
        x1: 30 + i * 4,
        y1: 58 + i * 8,
        x2: 44 + i * 4,
        y2: 51 + i * 8,
        stroke: P.bone,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
      }),
    ),
    drowned(d, 46, 64),
    flake(d, 46, 52, 7),
    arrow(d, 56, 54, 78, 43, P.bone),
    drowned(d, 100, 34),
    damage(d, 72, 30, '-4'),
    damage(d, 120, 22, '-2'),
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
