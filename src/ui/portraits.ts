/**
 * Portraits (portraits16): every face in the game, drawn in code as one SVG per speaker. Flat
 * shapes, an ink outline and one soft light, so they read on a phone at 28–64 px and in grayscale
 * by silhouette alone:
 *
 *   wren     a sou'wester with goggles over a spiky zigzag fringe; gold, a bolt behind her
 *   osric    a broad old sailor: knit cap, big rust beard, a scarf streaming off in the wind; teal
 *   hesper   a curled slate-blue hood, fur collar, calm half-lidded eyes, a shard clasp; blue
 *   narrator the old bell under the bay (narration has no face)
 *   villager a Saltby fisherwife in a knotted headscarf
 *   drowned  a kelp-hung hood with two pale lamps for eyes
 *   dredger                             the hulk with its claw and Gran's mill wheel
 *   anchor / choir / engine             the other bosses, each its relic with eyes
 *
 * Each picture is self-contained (fills are attributes, not CSS), so no stylesheet has to know it.
 * `mood` changes the eyes, brows and mouth; `small` drops the fine detail for the HUD dock;
 * `bust` (story17) is the story card's big, lit speaker.
 *
 * story17: the three heroes wear their 3D models' colours and kit (docs: src/render/units/
 * wrights.ts): Wren's mustard sou'wester, brass goggles and oilskin; Osric's knit watch cap, rust
 * beard, mint shirt, canvas apron and pale scarf; Hesper's slate-blue curled hood and fur collar.
 *
 *   portrait(id, { mood, small, bust })   a fresh <svg class="sw-face" data-face=id>
 *   SPEAKER_NAME / SPEAKER_COLOR    the label and its colour on a story card
 */
import { t } from '../content/copy';
import { heroMap } from '../content/registry';
import { type Mood, SPEAKERS, type SpeakerId } from '../content/story';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The outline: the HUD's line colour, a touch warmer. */
const INK = '#14202a';

export const SPEAKER_NAME: Readonly<Record<SpeakerId, string>> = {
  ...heroMap((h) => h.name),
  narrator: '',
  villager: t('portraits.villager'),
  drowned: t('portraits.drowned'),
  dredger: t('portraits.dredger'),
  anchor: t('portraits.anchor'),
  choir: t('portraits.choir'),
  engine: t('portraits.engine'),
};

/** A speaker's colour: the hero's own for the three wrights, a muted sea tone for the rest. */
export const SPEAKER_COLOR: Readonly<Record<SpeakerId, string>> = {
  ...heroMap((h) => h.color.ui),
  narrator: '#b9cdca',
  villager: '#d2c2f2',
  drowned: '#9fd6d0',
  dredger: '#cfc98a',
  anchor: '#b2c7d3',
  choir: '#b8c6f0',
  engine: '#e0ad6a',
};

type Attrs = Record<string, string | number>;
interface Pen {
  /** Append a shape. Fills and strokes are plain attributes. */
  add(tag: string, a: Attrs): void;
  /** A filled shape with the ink outline. */
  shape(d: string, fill: string, w?: number): void;
  /** An ink stroke only. */
  line(d: string, w?: number, color?: string): void;
  mood: Mood;
  small: boolean;
  /** story17: the story card's big bust (no badge; props beside the figure). */
  bust: boolean;
  /** Outline width at this detail level. */
  w: number;
}

let clipSeq = 0;

/**
 * A fresh portrait of `id`. Unknown ids throw: every speaker has a face of its own.
 *
 * story17, `bust`: the story card's big speaker (160–200 px). The same drawing with no badge or
 * disc, a taller box that leaves room for the hero's tool beside them (Wren's rod, Osric's fan,
 * Hesper's lantern), every fill a soft top-left-lit gradient and a rim light in the speaker's
 * colour down the right edge, so it reads as a lit toy like the 3D units, not a flat sticker.
 */
export function portrait(
  id: SpeakerId,
  opts: { mood?: Mood; small?: boolean; bust?: boolean } = {},
): SVGSVGElement {
  const draw = DRAW[id];
  if (!draw) throw new Error(`no portrait for "${id}"`);
  const bust = !!opts.bust;
  const small = !bust && !!opts.small;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', bust ? BUST_VIEWBOX : '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', bust ? 'sw-face sw-bust' : 'sw-face');
  svg.dataset.face = id;
  const mood = opts.mood ?? 'neutral';
  svg.dataset.mood = mood;
  if (small) svg.dataset.small = '';
  if (bust) svg.dataset.bust = '';
  const seq = ++clipSeq;
  const defs = document.createElementNS(SVG_NS, 'defs');
  svg.append(defs);
  const g = document.createElementNS(SVG_NS, 'g');
  if (bust) {
    g.setAttribute('filter', `url(#${rimFilter(defs, seq, SPEAKER_COLOR[id])})`);
  } else {
    // Everything sits inside the round badge.
    const clipId = `sw-face-clip-${seq}`;
    const clip = document.createElementNS(SVG_NS, 'clipPath');
    clip.setAttribute('id', clipId);
    const disc = document.createElementNS(SVG_NS, 'circle');
    for (const [k, v] of Object.entries({ cx: 32, cy: 32, r: 32 })) disc.setAttribute(k, String(v));
    clip.append(disc);
    defs.append(clip);
    g.setAttribute('clip-path', `url(#${clipId})`);
  }
  svg.append(g);
  const w = small ? 2.6 : bust ? 1.6 : 2;
  const pen: Pen = {
    add(tag, a) {
      const e = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
      g.append(e);
    },
    shape(d, fill, sw = w) {
      pen.add('path', { d, fill, stroke: INK, 'stroke-width': sw, 'stroke-linejoin': 'round' });
    },
    line(d, sw = w, color = INK) {
      pen.add('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': sw,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
    },
    mood,
    small,
    bust,
    w,
  };
  draw(pen);
  if (bust) shade(defs, g, seq);
  return svg;
}

/** The bust's box: the badge's 64 × 64 widened for a tool each side, cut flat at the waist. */
export const BUST_VIEWBOX = '-14 -6 92 72';

/** Mix a #rrggbb toward white (t > 0) or black (t < 0). */
function tint(hex: string, t: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(t >= 0 ? c + (255 - c) * t : c * (1 + t)),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * story17: soft volume. Every solid fill (not the ink, the white glints or the see-through
 * lights) becomes a radial gradient lit from the top left, the units' key light: lighter at the
 * top-left of each shape, its own colour in the middle, a shade darker at the far edge.
 */
function shade(defs: SVGDefsElement, g: SVGGElement, seq: number): void {
  const made = new Map<string, string>();
  for (const el of g.querySelectorAll<SVGElement>('[fill]')) {
    const fill = el.getAttribute('fill') ?? '';
    if (!/^#[0-9a-f]{6}$/i.test(fill) || fill === INK || fill.toLowerCase() === '#ffffff') continue;
    if (el.hasAttribute('opacity')) continue;
    let id = made.get(fill);
    if (!id) {
      id = `sw-bust-${seq}-${fill.slice(1)}`;
      const grad = document.createElementNS(SVG_NS, 'radialGradient');
      for (const [k, v] of Object.entries({
        id,
        cx: '0.34',
        cy: '0.28',
        r: '0.9',
        fx: '0.3',
        fy: '0.22',
      }))
        grad.setAttribute(k, v);
      for (const [off, c] of [
        ['0', tint(fill, 0.3)],
        ['0.55', fill],
        ['1', tint(fill, -0.32)],
      ] as const) {
        const stop = document.createElementNS(SVG_NS, 'stop');
        stop.setAttribute('offset', off);
        stop.setAttribute('stop-color', c);
        grad.append(stop);
      }
      defs.append(grad);
      made.set(fill, id);
    }
    el.setAttribute('fill', `url(#${id})`);
    el.dataset.base = fill;
  }
}

/**
 * story17: the rim light. A thin crescent of the speaker's colour, lifted toward white, along
 * the silhouette's right and top edge (the light behind them), over the ink line; plus a soft
 * shadow under the figure. Returns the filter's id.
 */
function rimFilter(defs: SVGDefsElement, seq: number, color: string): string {
  const id = `sw-bust-rim-${seq}`;
  const f = document.createElementNS(SVG_NS, 'filter');
  for (const [k, v] of Object.entries({
    id,
    x: '-10%',
    y: '-10%',
    width: '120%',
    height: '120%',
    'color-interpolation-filters': 'sRGB',
  }))
    f.setAttribute(k, v);
  const prim = (tag: string, a: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
    f.append(e);
    return e;
  };
  prim('feOffset', { in: 'SourceAlpha', dx: '-1.6', dy: '1.1', result: 'shift' });
  prim('feComposite', { in: 'SourceAlpha', in2: 'shift', operator: 'out', result: 'edge' });
  prim('feGaussianBlur', { in: 'edge', stdDeviation: '0.35', result: 'soft' });
  prim('feFlood', { 'flood-color': tint(color, 0.45), 'flood-opacity': '0.95' });
  prim('feComposite', { in2: 'soft', operator: 'in', result: 'rim' });
  prim('feComposite', { in: 'rim', in2: 'SourceAlpha', operator: 'in', result: 'rimIn' });
  prim('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: '1.6', result: 'blur' });
  prim('feOffset', { in: 'blur', dx: '0.8', dy: '1.6', result: 'drop' });
  prim('feFlood', { 'flood-color': '#02080a', 'flood-opacity': '0.45' });
  prim('feComposite', { in2: 'drop', operator: 'in', result: 'shadow' });
  const merge = prim('feMerge', {});
  for (const n of ['shadow', 'SourceGraphic', 'rimIn']) {
    const m = document.createElementNS(SVG_NS, 'feMergeNode');
    m.setAttribute('in', n);
    merge.append(m);
  }
  defs.append(f);
  return id;
}

// ---- shared parts ----------------------------------------------------------------------------

/** The badge: a flat colour with one soft light up and to the left. A bust has no badge. */
function ground(p: Pen, color: string, light: string): void {
  if (p.bust) return;
  p.add('rect', { x: 0, y: 0, width: 64, height: 64, fill: color });
  p.add('circle', { cx: 26, cy: 22, r: 24, fill: light, opacity: 0.45 });
}

/** Two eyes at (x1, y) and (x2, y), drawn for the mood. `r` is the eye's half-width. */
function eyes(p: Pen, x1: number, x2: number, y: number, r = 2): void {
  for (const x of [x1, x2]) {
    if (p.mood === 'happy') {
      p.line(`M${x - r - 0.4} ${y + 0.8}q${r + 0.4} -${r * 1.6} ${2 * r + 0.8} 0`, p.w * 0.95);
      continue;
    }
    p.add('ellipse', { cx: x, cy: y, rx: r, ry: r * 1.25, fill: INK });
    if (!p.small)
      p.add('circle', { cx: x + r * 0.35, cy: y - r * 0.45, r: r * 0.38, fill: '#ffffff' });
  }
}

/** Worried brows: tilted up toward the middle. Else none (the hair or brim does the framing). */
function worryBrows(p: Pen, x1: number, x2: number, y: number, color = INK): void {
  if (p.mood !== 'worried') return;
  p.line(`M${x1 - 2.6} ${y + 0.6}L${x1 + 2.4} ${y - 1.4}`, p.w * 0.9, color);
  p.line(`M${x2 + 2.6} ${y + 0.6}L${x2 - 2.4} ${y - 1.4}`, p.w * 0.9, color);
}

/** A mouth centred on (x, y), drawn for the mood. */
function mouth(p: Pen, x: number, y: number, wide = 3.4): void {
  if (p.mood === 'happy') {
    p.shape(
      `M${x - wide - 0.6} ${y - 0.6}q${wide + 0.6} ${wide * 1.8} ${2 * wide + 1.2} 0z`,
      '#7a2e3a',
      p.w * 0.8,
    );
  } else if (p.mood === 'worried') {
    p.line(
      `M${x - wide * 0.8} ${y + 1}q${wide * 0.4} -1.4 ${wide * 0.8} 0t${wide * 0.8} 0`,
      p.w * 0.85,
    );
  } else {
    p.line(`M${x - wide} ${y - 0.4}q${wide} ${wide * 0.7} ${2 * wide} 0`, p.w * 0.85);
  }
}

function cheeks(p: Pen, x1: number, x2: number, y: number): void {
  if (p.small) return;
  for (const x of [x1, x2])
    p.add('ellipse', { cx: x, cy: y, rx: 2.4, ry: 1.6, fill: '#ff9f8f', opacity: 0.55 });
}

/** A four-point sparkle (frost, light). */
function sparkle(p: Pen, x: number, y: number, s: number, fill: string, opacity = 1): void {
  p.add('path', {
    d: `M${x} ${y - s}Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}z`,
    fill,
    opacity,
  });
}

// ---- the wrights -----------------------------------------------------------------------------

function wren(p: Pen): void {
  ground(p, '#ffd23f', '#fff6cf');
  // Her motif: a big pale bolt in the sky behind her.
  p.add('path', { d: 'M14 2L5 22h8L7 36L24 14h-8L22 2z', fill: '#fff8dc', opacity: 0.8 });
  // story17, bust: her copper rod beside her, crowned with charge (the model's rod).
  if (p.bust) {
    p.add('circle', { cx: 60, cy: 9, r: 10, fill: '#fff1c2', opacity: 0.35 });
    p.shape('M57.6 66L58.6 13h2.8L62.4 66z', '#b0673a', 1.2);
    p.line('M56 15l-2.4 -4.4M64 15l2.4 -4.4M60 13.5V7.5', 1.6, '#b0673a');
    p.add('circle', { cx: 60, cy: 9, r: 4.4, fill: '#fff1c2', stroke: INK, 'stroke-width': 1.2 });
  }
  // The mustard oilskin coat with its dark collar, a leather strap and brass buttons.
  p.shape('M7 66C8 54 17 49 32 49S56 54 57 66z', '#f2b81f');
  p.shape('M21 49.5C25 54 39 54 43 49.5L45 54C39 59.5 25 59.5 19 54z', '#b8860f');
  if (!p.small) {
    p.line('M17 56L37 66', 2.6, '#5a3f2c');
    p.add('circle', { cx: 28, cy: 61, r: 1.3, fill: '#d9a640', stroke: INK, 'stroke-width': 0.8 });
    p.shape('M47 54l-3.6 5.4h2.6l-1.6 4.6 5-6.2h-2.7l1.8-3.8z', '#fff1c2', 1.2);
  }
  p.shape('M28 42h8v9h-8z', '#f3c9a4');
  // Brown spikes escaping under the hat at both sides (quick, bold).
  p.shape('M20.5 31L13 35.5l6.4 0.4L15 42.5l6.6 -3.5z', '#6a3d27');
  p.shape('M43.5 31L51 35.5l-6.4 0.4L49 42.5l-6.6 -3.5z', '#6a3d27');
  p.add('ellipse', {
    cx: 32,
    cy: 36,
    rx: 12.5,
    ry: 13,
    fill: '#f3c9a4',
    stroke: INK,
    'stroke-width': p.w,
  });
  // The fringe: a zigzag like a spark under the brim.
  p.shape(
    'M20.5 28.5L23 34L26.5 29.5L29.5 34.5L32.5 29.5L36 34L39 29.5L42 33.5L43.5 28.5z',
    '#6a3d27',
  );
  // The sou'wester: a mustard dome over a wide brim that dips at the back.
  p.shape('M19 26C19 14.5 25 9.5 32 9.5S45 14.5 45 26z', '#e8a816');
  p.shape(
    'M8.5 28.5C9 24.5 19 22.5 32 22.5S55 24.5 55.5 28.5C55 31.5 46 30 32 29.5S9 31.5 8.5 28.5z',
    '#b8860f',
  );
  if (!p.small) p.line('M24 13.5C26 11.5 29 10.8 31 10.8', 1.4, '#ffe08a');
  // Brass goggles pushed up on the hat.
  p.line('M19.5 20.5h25', p.small ? 2.4 : 1.8, '#5a3f2c');
  for (const x of [27, 37]) {
    p.add('circle', {
      cx: x,
      cy: 19.5,
      r: 3.8,
      fill: '#d9a640',
      stroke: INK,
      'stroke-width': p.w * 0.85,
    });
    p.add('circle', { cx: x, cy: 19.5, r: 2.2, fill: '#9fd8e8' });
    if (!p.small) p.add('circle', { cx: x - 0.8, cy: 18.7, r: 0.8, fill: '#ffffff' });
  }
  eyes(p, 27, 37.5, 37, 2.2);
  worryBrows(p, 27, 37.5, 32.6, '#6a3d27');
  cheeks(p, 23.5, 41, 41);
  mouth(p, 32.2, 43, 3.2);
}

function osric(p: Pen): void {
  ground(p, '#3ee6a8', '#d8fff0');
  // Wind lines behind him.
  if (!p.small) {
    p.line('M3 22q8 -5 16 0', 2.2, '#e9fff6');
    p.line('M4 30q6 -3 11 0', 2.2, '#e9fff6');
  }
  // story17, bust: his sailcloth fan in its brass ring, held up beside him (the model's fan).
  if (p.bust) {
    p.add('circle', { cx: 0, cy: 42, r: 12, fill: '#d9a640', stroke: INK, 'stroke-width': p.w });
    p.add('circle', {
      cx: 0,
      cy: 42,
      r: 9.6,
      fill: '#bcd8cb',
      stroke: INK,
      'stroke-width': p.w * 0.7,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      p.line(
        `M0 42L${(Math.cos(a) * 9.6).toFixed(2)} ${(42 + Math.sin(a) * 9.6).toFixed(2)}`,
        1,
        INK,
      );
    }
    p.add('circle', { cx: 0, cy: 42, r: 2, fill: '#d9a640', stroke: INK, 'stroke-width': 0.9 });
  }
  // His scarf streams off up and to the right on the wind: the silhouette's broad flag.
  p.shape('M38 49C44 40 49 30 52 19L58 25L64 17L67 30C62 42 54 51 44 56z', '#cfeee2');
  if (!p.small) p.line('M46 44L56 36M50 35L59 28', 1.8, '#2fb88a');
  // A wide mint sailmaker's shirt, the canvas apron's bib and a rope sash: he is broad.
  p.shape('M-2 66C0 54 13 49 32 49S64 54 66 66z', '#2fb88a');
  p.shape('M24 55.5h16V66H24z', '#e6dcc0', p.w * 0.85);
  if (!p.small) p.line('M10 58Q26 61 46 66', 2.4, '#a48c5e');
  p.shape('M17 49.5C23 55 41 55 47 49.5L48 55C41 59 23 59 16 55z', '#cfeee2');
  // Head, broad and ruddy.
  p.add('ellipse', {
    cx: 32,
    cy: 34,
    rx: 14.5,
    ry: 14,
    fill: '#e8ad86',
    stroke: INK,
    'stroke-width': p.w,
  });
  // The beard: big, round and rust-red, like the model's.
  p.shape(
    'M17.5 35C17 47 23.5 56 32 56S47 47 46.5 35C43.5 41 38.5 43 32 43S20.5 41 17.5 35z',
    '#a8623c',
  );
  if (!p.small) p.line('M24 48q2 3 4 4M40 48q-2 3 -4 4', 1.1, '#cf8a5e');
  // The tall knit watch cap, slumped to one side, a mint cuff and a pale bobble.
  p.shape('M18 24C17 14 24 8 33 8.5C41 9 47 13 46 24z', '#1f6f5c');
  p.add('circle', { cx: 42.5, cy: 9.5, r: 3.4, fill: '#cfeee2', stroke: INK, 'stroke-width': p.w });
  p.shape(
    'M16.5 21h31a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-31a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5z',
    '#2fb88a',
  );
  if (!p.small) for (const x of [21, 26.5, 32, 37.5, 43]) p.line(`M${x} 22.6v3.2`, 1.2, '#1f6f5c');
  // Bushy rust brows, which tilt when worried.
  const t = p.mood === 'worried' ? -1.8 : 0; // worried: inner ends up
  p.shape(
    `M20 ${33 - t}C21.5 ${29.5 - t} 27 ${29.5 + t} 29.5 ${32 + t}C26.5 ${32.5 + t} 23.5 33 20 ${34.5 - t}z`,
    '#a8623c',
    p.w * 0.8,
  );
  p.shape(
    `M44 ${33 - t}C42.5 ${29.5 - t} 37 ${29.5 + t} 34.5 ${32 + t}C37.5 ${32.5 + t} 40.5 33 44 ${34.5 - t}z`,
    '#a8623c',
    p.w * 0.8,
  );
  eyes(p, 26, 38, 36.5, 1.7);
  if (!p.small && p.mood !== 'worried') {
    p.line('M20.5 37l-2 -0.8M20.5 39l-2 0.4', 1.1);
    p.line('M43.5 37l2 -0.8M43.5 39l2 0.4', 1.1);
  }
  // A round nose over a sweeping moustache; the mouth peeks out under it.
  if (p.mood === 'happy') p.shape('M28.5 46q3.5 5 7 0z', '#7a2e3a', p.w * 0.8);
  else if (p.mood === 'worried') p.line('M29.5 47.5q2.5 -1.5 5 0', p.w * 0.85);
  p.shape(
    'M23 45C26 41 30 41.5 32 43C34 41.5 38 41 41 45C37.5 46.5 35 46 32 44.8C29 46 26.5 46.5 23 45z',
    '#c47a4c',
    p.w * 0.85,
  );
  p.add('circle', {
    cx: 32,
    cy: 40.5,
    r: 2.8,
    fill: '#de8d6e',
    stroke: INK,
    'stroke-width': p.w * 0.85,
  });
}

function hesper(p: Pen): void {
  ground(p, '#62c2ff', '#e2f4ff');
  if (!p.small) {
    sparkle(p, 9, 14, 4, '#ffffff', 0.9);
    sparkle(p, 55, 46, 3, '#ffffff', 0.8);
  }
  // story17, bust: her fen lantern on its hook, the coldest light on the coast (the model's).
  if (p.bust) {
    p.add('circle', { cx: 4, cy: 44, r: 13, fill: '#a8e1ff', opacity: 0.35 });
    p.line('M4 26v8', 1.6, '#d9a640');
    p.shape('M-1 36h10l-1.4 15h-7.2z', '#2a3c4c', 1.2);
    p.add('path', { d: 'M4 39c3 3.5 2.6 7.5 0 9.5c-2.6 -2 -3 -6 0 -9.5z', fill: '#e6f8ff' });
    p.shape('M-2 34h12v2.4h-12z', '#d9a640', 1.1);
    p.shape('M-1.6 50.6h11.2v2.2h-11.2z', '#d9a640', 1.1);
  }
  // The slate-blue cloak, its darker layer and a fur collar.
  p.shape('M6 66C8 53 18 48 32 48S56 53 58 66z', '#3f9de6');
  if (!p.small) p.shape('M14 66C16 58 22 55 32 55S48 58 50 66z', '#2a62a8', p.w * 0.8);
  // The hood, curling up to a point at its crown.
  p.shape(
    'M11 57C9 38 15 21 32 15.5C49 21 55 38 53 57C46 52 39 50.5 32 50.5S18 52 11 57z',
    '#3f9de6',
  );
  p.line('M32 16C29 10 32 4.5 37 4.5C41.5 4.5 42.5 9.5 39.5 11', p.small ? 7 : 6.4, INK);
  p.line('M32 16C29 10 32 4.5 37 4.5C41.5 4.5 42.5 9.5 39.5 11', p.small ? 3.6 : 3.6, '#3f9de6');
  // Deep shadow inside the hood.
  p.shape(
    'M18 51C16.5 37 22 26 32 24C42 26 47.5 37 46 51C41 48.5 36.5 47.5 32 47.5S23 48.5 18 51z',
    '#1c3358',
  );
  // Face, framed by dark hair parted in the middle.
  p.add('ellipse', {
    cx: 32,
    cy: 37.5,
    rx: 11,
    ry: 12,
    fill: '#c68a64',
    stroke: INK,
    'stroke-width': p.w,
  });
  p.shape(
    'M21 38C20.5 30 25.5 26 32 26S43.5 30 43 38C41 33.5 37 31 33 30.5L32 33L31 30.5C27 31 23 33.5 21 38z',
    '#1d2236',
  );
  // Calm, precise eyes: half-lidded unless she is pleased or worried.
  if (p.mood === 'neutral') {
    for (const x of [27.5, 36.5]) {
      p.add('path', { d: `M${x - 2} 38.5a2 2.3 0 0 0 4 0z`, fill: INK });
      if (!p.small) p.add('circle', { cx: x + 0.6, cy: 39.3, r: 0.7, fill: '#a8e1ff' });
      p.line(`M${x - 2.7} 38.3h5.4`, p.w * 0.9);
    }
  } else {
    eyes(p, 27.5, 36.5, 38.5, 1.9);
  }
  worryBrows(p, 27.5, 36.5, 34);
  cheeks(p, 24.5, 39.5, 42);
  mouth(p, 32, 44.5, 2.4);
  // The fur collar round her throat, and an ice-shard clasp.
  p.shape(
    'M15 53C17 49 21 50 23 48.5C25 50.5 28 49 32 50C36 49 39 50.5 41 48.5C43 50 47 49 49 53C45 56 39 55.5 32 56S19 56 15 53z',
    '#f0e8d4',
    p.w * 0.9,
  );
  p.shape('M32 51l3 3.8L32 60l-3 -5.2z', '#a8e1ff', p.small ? 2 : 1.4);
}

// ---- the coast -------------------------------------------------------------------------------

function narrator(p: Pen): void {
  ground(p, '#5f7e8c', '#c8dbe2');
  // Sea swells.
  p.shape('M-2 52q8 -6 16 0t16 0t16 0t16 0V66H-2z', '#2f5566');
  if (!p.small) p.line('M4 58q6 -3 12 0M36 59q6 -3 12 0', 1.5, '#9cc4cf');
  // The old bell, ringing.
  p.shape('M28.5 12a3.5 3.5 0 1 1 7 0v2h-7z', '#b98535');
  p.shape(
    'M32 13.5C23 13.5 20 21 20 30C20 38 17 41 14.5 44H49.5C47 41 44 38 44 30C44 21 41 13.5 32 13.5z',
    '#d9a44a',
  );
  if (!p.small) p.line('M24 30C24 23 26.5 18.5 30 17.5', 1.8, '#f6d48a');
  p.shape('M14 43.5h36v3.5H14z', '#b98535');
  p.add('circle', { cx: 32, cy: 50, r: 3.4, fill: '#8a6026', stroke: INK, 'stroke-width': p.w });
  p.line('M11 26q-3 6 0 12M53 26q3 6 0 12', p.w, '#eef6f8');
}

function villager(p: Pen): void {
  ground(p, '#a98fd8', '#efe6ff');
  p.shape('M6 66C8 54 18 49 32 49S56 54 58 66z', '#5d6b8a');
  p.shape('M24 49L32 58L40 49z', '#efe2c4', p.w * 0.8);
  p.shape('M28 42h8v9h-8z', '#eec09a');
  p.add('ellipse', {
    cx: 32,
    cy: 36,
    rx: 12.5,
    ry: 12.5,
    fill: '#eec09a',
    stroke: INK,
    'stroke-width': p.w,
  });
  // Grey curls at the temples, under a knotted headscarf.
  p.shape('M19.5 36a3 3 0 0 1 0 -6a3 3 0 0 1 3 -2l1 8z', '#d9d6cf', p.w * 0.8);
  p.shape('M44.5 36a3 3 0 0 0 0 -6a3 3 0 0 0 -3 -2l-1 8z', '#d9d6cf', p.w * 0.8);
  p.shape(
    'M18 32C17 19 24 13.5 32 13.5S47 19 46 32C42 27.5 37 25.5 32 25.5S22 27.5 18 32z',
    '#e0a23a',
  );
  if (!p.small)
    for (const [x, y] of [
      [26, 18],
      [33, 17],
      [39, 21],
      [29, 23],
      [36, 24],
    ] as const)
      p.add('circle', { cx: x, cy: y, r: 1.3, fill: '#fff2d0' });
  p.shape('M44 30l8 -2l-2 7z', '#e0a23a', p.w * 0.9);
  eyes(p, 27.5, 36.5, 37, 1.7);
  worryBrows(p, 27.5, 36.5, 32.5);
  cheeks(p, 24, 40, 41);
  mouth(p, 32, 43, 3);
}

function drowned(p: Pen): void {
  ground(p, '#2f4b4f', '#6f9a98');
  // A sodden, kelp-hung hood; inside, only two pale lamps.
  p.shape('M5 66C6 44 14 18 32 13C50 18 58 44 59 66z', '#3f5f5c');
  p.shape('M19 50C18 36 23 26 32 25C41 26 46 36 45 50C41 47 36.5 46 32 46S23 47 19 50z', '#0e1a1c');
  // Kelp.
  p.shape('M14 30C17 36 15 44 19 52L15 54C11 46 13 38 10 33z', '#5d8a4c', p.w * 0.85);
  p.shape('M47 24C46 32 51 40 48 50L52 52C55 42 50 33 51 26z', '#5d8a4c', p.w * 0.85);
  if (!p.small) {
    p.add('circle', { cx: 24, cy: 22, r: 1.6, fill: '#9cc9c4' });
    p.add('circle', { cx: 41, cy: 19, r: 1.2, fill: '#9cc9c4' });
    p.add('path', { d: 'M30 56q2 -4 4 0a2 2 0 0 1 -4 0z', fill: '#9fd6d0', opacity: 0.8 });
  }
  const sad = p.mood !== 'happy';
  for (const x of [27, 37]) {
    p.add('ellipse', { cx: x, cy: 36, rx: 2.8, ry: sad ? 2.2 : 3, fill: '#dffaf4' });
    if (!p.small) p.add('circle', { cx: x, cy: 36, r: 5, fill: '#bff3ea', opacity: 0.18 });
  }
}

/** A boss's two glowing eyes. */
function lamps(p: Pen, x1: number, x2: number, y: number, r = 2.6): void {
  for (const x of [x1, x2]) {
    p.add('ellipse', {
      cx: x,
      cy: y,
      rx: r,
      ry: r * 0.85,
      fill: '#dffaf4',
      stroke: INK,
      'stroke-width': p.w * 0.8,
    });
    if (!p.small) p.add('circle', { cx: x, cy: y, r: r * 2, fill: '#bff3ea', opacity: 0.2 });
  }
}

function dredger(p: Pen): void {
  ground(p, '#6d7448', '#c6cc96');
  // boss18: the hulk the board shows. A spined bone carapace over violet shoulders, a low jawed
  // head with two lamps, a bone claw on one arm and Gran's mill wheel on the other.
  for (const [x, h] of [
    [19, 9],
    [27, 12],
    [36, 12],
    [44, 9],
  ] as const) {
    p.shape(`M${x - 4} 16L${x} ${16 - h}L${x + 4} 16z`, '#f1ecdc', p.w * 0.85);
  }
  p.add('ellipse', {
    cx: 32,
    cy: 22,
    rx: 21,
    ry: 12,
    fill: '#ddd5bf',
    stroke: INK,
    'stroke-width': p.w,
  });
  if (!p.small) p.line('M22 18l5 3l4 -2l5 3', p.w * 0.6);
  // Shoulders and arms.
  p.shape('M6 64C5 50 8 36 18 31C24 28 40 28 46 31C56 36 59 50 58 64z', '#9c88c6');
  // The claw (its right, our left): a bone pincer open over the mud.
  p.shape('M4 48C3 40 9 35 15 37C18 38 18 42 15 43C11 42 8 44 9 49z', '#ece6d4', p.w * 0.9);
  p.shape('M6 52C8 56 14 57 17 53C15 51 12 52 10 50z', '#f7f2e4', p.w * 0.9);
  // The head: violet, a bone brow, two pale lamps, a jaw of teeth.
  p.add('ellipse', {
    cx: 32,
    cy: 40,
    rx: 12,
    ry: 9,
    fill: '#ab98cf',
    stroke: INK,
    'stroke-width': p.w,
  });
  p.shape('M20 36C24 31 40 31 44 36L42 38C38 35 26 35 22 38z', '#e6dfca', p.w * 0.85);
  lamps(p, 27, 37, 40, p.mood === 'worried' ? 2.2 : 2.6);
  p.shape('M24 45h16l-1.5 3.5h-13z', '#e6dfca', p.w * 0.8);
  if (!p.small)
    for (const x of [27, 30.5, 34, 37.5])
      p.shape(`M${x - 1.2} 45L${x} 42.6L${x + 1.2} 45z`, '#ffffff', p.w * 0.5);
  // Gran's mill wheel (its left, our right), dripping, its paddles for buckets.
  const [wx, wy] = [51, 49];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.shape(
      `M${wx + c * 9 - s * 2.6} ${wy + s * 9 + c * 2.6}L${wx + c * 15 - s * 3} ${wy + s * 15 + c * 3}L${wx + c * 15 + s * 3} ${wy + s * 15 - c * 3}L${wx + c * 9 + s * 2.6} ${wy + s * 9 - c * 2.6}z`,
      '#8a6440',
      p.w * 0.8,
    );
  }
  p.add('circle', { cx: wx, cy: wy, r: 11, fill: '#6b4a2f', stroke: INK, 'stroke-width': p.w });
  p.add('circle', {
    cx: wx,
    cy: wy,
    r: 7.5,
    fill: '#3d2b1d',
    stroke: INK,
    'stroke-width': p.w * 0.8,
  });
  p.add('circle', {
    cx: wx,
    cy: wy,
    r: 3,
    fill: '#7f898e',
    stroke: INK,
    'stroke-width': p.w * 0.8,
  });
  // Reeds hanging off the wheel.
  p.shape('M44 38C45 42 43 45 45 49L43 50C41 46 43 42 42 38.5z', '#5d8a4c', p.w * 0.7);
}

function anchor(p: Pen): void {
  ground(p, '#566f7d', '#b9cfda');
  // The chain, slack from above.
  if (!p.small)
    for (const y of [-1, 6])
      p.add('ellipse', {
        cx: 32,
        cy: y,
        rx: 2.6,
        ry: 4,
        fill: 'none',
        stroke: INK,
        'stroke-width': 3.2,
      });
  // The Marigold's anchor: ring, shank, stock and flukes, barnacled, with eyes in the crown.
  p.add('circle', { cx: 32, cy: 14, r: 5.5, fill: 'none', stroke: INK, 'stroke-width': 6 });
  p.add('circle', { cx: 32, cy: 14, r: 5.5, fill: 'none', stroke: '#8fa3ad', 'stroke-width': 2.6 });
  p.shape('M17 21h30a2 2 0 0 1 0 5H17a2 2 0 0 1 0 -5z', '#7d8f99');
  p.shape('M28 24h8V48h-8z', '#7d8f99');
  p.shape(
    'M8 36C10 50 20 57 32 57S54 50 56 36L50 39L52 42C48 48 41 51 36 51V48h-8v3C23 51 16 48 12 42L14 39z',
    '#7d8f99',
  );
  if (!p.small)
    for (const [x, y] of [
      [22, 52],
      [44, 50],
      [31, 44],
      [19, 24],
    ] as const)
      p.add('circle', { cx: x, cy: y, r: 1.6, fill: '#e7e2d3', stroke: INK, 'stroke-width': 0.9 });
  lamps(p, 26, 38, 33, 2.8);
}

function choir(p: Pen): void {
  ground(p, '#4f5f86', '#aab8dd');
  // Three hooded singers, mouths open on one long note.
  const singer = (x: number, y: number, s: number) => {
    p.shape(
      `M${x - 11 * s} ${y + 24 * s}C${x - 11 * s} ${y + 6 * s} ${x - 7 * s} ${y - 6 * s} ${x} ${y - 9 * s}C${x + 7 * s} ${y - 6 * s} ${x + 11 * s} ${y + 6 * s} ${x + 11 * s} ${y + 24 * s}z`,
      '#3a4a6a',
    );
    p.add('ellipse', {
      cx: x,
      cy: y + 4 * s,
      rx: 6.2 * s,
      ry: 7 * s,
      fill: '#0e1626',
      stroke: INK,
      'stroke-width': p.w * 0.8,
    });
    for (const dx of [-2.4, 2.4])
      p.add('ellipse', {
        cx: x + dx * s,
        cy: y + 2 * s,
        rx: 1.3 * s,
        ry: 1.1 * s,
        fill: '#dffaf4',
      });
    p.add('ellipse', { cx: x, cy: y + 6.6 * s, rx: 1.4 * s, ry: 2 * s, fill: '#dffaf4' });
  };
  singer(16, 34, 0.85);
  singer(48, 34, 0.85);
  singer(32, 30, 1.05);
  if (!p.small) {
    p.shape('M50 9v9a2.6 2.2 0 1 1 -1.6 -2V11l6 -1.6v2.4z', '#dffaf4', 1.1);
    sparkle(p, 12, 14, 2.6, '#dffaf4', 0.8);
  }
}

function engine(p: Pen): void {
  ground(p, '#33434b', '#7d949e');
  // The whirlpool behind it.
  if (!p.small) {
    p.line('M6 40a26 20 0 0 1 52 -6', 2, '#5d7a86');
    p.line('M58 46a26 20 0 0 1 -50 4', 2, '#5d7a86');
  }
  // A rusted brass gear with one great eye.
  const teeth = 10;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / teeth / 2;
    const pt = (a: number, r: number) => `${32 + Math.cos(a) * r} ${33 + Math.sin(a) * r}`;
    d += `${i ? 'L' : 'M'}${pt(a0 - 0.12, 20)}L${pt(a0 + 0.05, 25)}L${pt(a1 - 0.05, 25)}L${pt(a1 + 0.12, 20)}`;
  }
  p.shape(`${d}z`, '#b8823f');
  p.add('circle', { cx: 32, cy: 33, r: 15, fill: '#8f6230', stroke: INK, 'stroke-width': p.w });
  p.add('ellipse', {
    cx: 32,
    cy: 33,
    rx: 10,
    ry: p.mood === 'worried' ? 4.5 : 7,
    fill: '#e9f7f3',
    stroke: INK,
    'stroke-width': p.w,
  });
  p.add('circle', {
    cx: 32,
    cy: 33,
    r: 4,
    fill: '#2d6f7a',
    stroke: INK,
    'stroke-width': p.w * 0.8,
  });
  p.add('circle', { cx: 32, cy: 33, r: 1.6, fill: INK });
  if (!p.small) p.add('circle', { cx: 33.5, cy: 31.2, r: 1, fill: '#ffffff' });
}

const DRAW: Readonly<Record<SpeakerId, (p: Pen) => void>> = {
  wren,
  osric,
  hesper,
  narrator,
  villager,
  drowned,
  dredger,
  anchor,
  choir,
  engine,
};

/** Every speaker has a drawer (a test asserts it against SPEAKERS). */
export const PORTRAIT_IDS: readonly SpeakerId[] = SPEAKERS.filter((s) => s in DRAW);
