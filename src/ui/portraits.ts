/**
 * Portraits (portraits16): every face in the game, drawn in code as one SVG per speaker. Flat
 * shapes, an ink outline and one soft light, so they read on a phone at 28–64 px and in grayscale
 * by silhouette alone:
 *
 *   wren     spiky wind-swept hair with a zigzag fringe and a bolt clip; gold, a bolt behind her
 *   osric    a broad old sailor: knit cap, big white beard, a scarf streaming off in the wind; teal
 *   hesper   a pale hood crowned with ice shards, calm half-lidded eyes, a shard clasp; blue
 *   narrator the old bell under the bay (narration has no face)
 *   villager a Saltby fisherwife in a knotted headscarf
 *   drowned  a kelp-hung hood with two pale lamps for eyes
 *   dredger / anchor / choir / engine   the bosses, each its relic with eyes
 *
 * Each picture is self-contained (fills are attributes, not CSS), so no stylesheet has to know it.
 * `mood` changes the eyes, brows and mouth; `small` drops the fine detail for the HUD dock.
 *
 *   portrait(id, { mood, small })   a fresh <svg class="sw-face" data-face=id>
 *   SPEAKER_NAME / SPEAKER_COLOR    the label and its colour on a story card
 */
import { type Mood, SPEAKERS, type SpeakerId } from '../content/story';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The outline: the HUD's line colour, a touch warmer. */
const INK = '#14202a';

export const SPEAKER_NAME: Readonly<Record<SpeakerId, string>> = {
  wren: 'Wren',
  osric: 'Osric',
  hesper: 'Hesper',
  narrator: '',
  villager: 'Villager',
  drowned: 'The Drowned',
  dredger: 'The Dredger',
  anchor: 'The Anchor',
  choir: 'The Choir',
  engine: 'The Engine',
};

/** A speaker's colour: the hero's own for the three wrights, a muted sea tone for the rest. */
export const SPEAKER_COLOR: Readonly<Record<SpeakerId, string>> = {
  wren: '#ffd23f',
  osric: '#3ee6a8',
  hesper: '#62c2ff',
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
  /** Outline width at this detail level. */
  w: number;
}

let clipSeq = 0;

/** A fresh portrait of `id`. Unknown ids throw: every speaker has a face of its own. */
export function portrait(
  id: SpeakerId,
  opts: { mood?: Mood; small?: boolean } = {},
): SVGSVGElement {
  const draw = DRAW[id];
  if (!draw) throw new Error(`no portrait for "${id}"`);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sw-face');
  svg.dataset.face = id;
  const mood = opts.mood ?? 'neutral';
  svg.dataset.mood = mood;
  if (opts.small) svg.dataset.small = '';
  // Everything sits inside the round badge.
  const clipId = `sw-face-clip-${++clipSeq}`;
  const defs = document.createElementNS(SVG_NS, 'defs');
  const clip = document.createElementNS(SVG_NS, 'clipPath');
  clip.setAttribute('id', clipId);
  const disc = document.createElementNS(SVG_NS, 'circle');
  for (const [k, v] of Object.entries({ cx: 32, cy: 32, r: 32 })) disc.setAttribute(k, String(v));
  clip.append(disc);
  defs.append(clip);
  svg.append(defs);
  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('clip-path', `url(#${clipId})`);
  svg.append(g);
  const small = !!opts.small;
  const w = small ? 2.6 : 2;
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
    w,
  };
  draw(pen);
  return svg;
}

// ---- shared parts ----------------------------------------------------------------------------

/** The badge: a flat colour with one soft light up and to the left. */
function ground(p: Pen, color: string, light: string): void {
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
  // Jacket, gold-orange scarf, a bolt badge.
  p.shape('M7 66C8 54 17 49 32 49S56 54 57 66z', '#33475f');
  p.shape('M21 49.5C25 54 39 54 43 49.5L45 54C39 59.5 25 59.5 19 54z', '#f39a2b');
  if (!p.small) p.shape('M47 54l-3.6 5.4h2.6l-1.6 4.6 5-6.2h-2.7l1.8-3.8z', '#ffd23f', 1.2);
  p.shape('M28 42h8v9h-8z', '#f9d2b0');
  // Back hair: short and spiky, swept up and to the right (quick, bold).
  p.shape(
    'M17 37C14 27 17 18 26 14L23 5L32 11L36 1L40 11.5L50 6.5L46 16C50 21 50.5 29 47.5 37z',
    '#6a3d27',
  );
  p.add('ellipse', {
    cx: 32,
    cy: 34.5,
    rx: 13,
    ry: 13.5,
    fill: '#f9d2b0',
    stroke: INK,
    'stroke-width': p.w,
  });
  // The fringe: a zigzag like a spark across the brow.
  p.shape(
    'M19 33C18.5 23 24.5 18.5 33 18.5C40 18.5 45.5 22.5 46 30L41.5 26.5L38.5 32L35 25.5L30 31L28.5 25z',
    '#6a3d27',
  );
  // Bolt hair clip.
  p.shape('M44 16.5L39.5 23.5h3.2L40.8 29L47 21h-3.2L45.8 16.5z', '#ffd23f', p.small ? 2 : 1.4);
  eyes(p, 27, 37.5, 36.5, 2.2);
  worryBrows(p, 27, 37.5, 31.5, '#6a3d27');
  cheeks(p, 23.5, 41, 40.5);
  mouth(p, 32.2, 42.5, 3.2);
}

function osric(p: Pen): void {
  ground(p, '#3ee6a8', '#d8fff0');
  // Wind lines behind him.
  if (!p.small) {
    p.line('M3 22q8 -5 16 0', 2.2, '#e9fff6');
    p.line('M4 30q6 -3 11 0', 2.2, '#e9fff6');
  }
  // His scarf streams off up and to the right on the wind: the silhouette's broad flag.
  p.shape('M38 49C44 40 49 30 52 19L58 25L64 17L67 30C62 42 54 51 44 56z', '#0f6f5c');
  if (!p.small) p.line('M46 44L56 36M50 35L59 28', 1.8, '#bff7e3');
  // A wide oilskin coat: he is broad.
  p.shape('M-2 66C0 54 13 49 32 49S64 54 66 66z', '#7b5538');
  p.shape('M17 49.5C23 55 41 55 47 49.5L48 56C41 60 23 60 16 56z', '#0f6f5c');
  if (!p.small) p.line('M21 55.5Q32 58.5 43 55.5', 1.6, '#bff7e3');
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
  // The beard: big, white, round.
  p.shape(
    'M17.5 35C17 47 23.5 56 32 56S47 47 46.5 35C43.5 41 38.5 43 32 43S20.5 41 17.5 35z',
    '#f1eee6',
  );
  // Knit cap, a short dome with a turned-up cuff.
  p.shape('M18 24C18 14 24.5 9 32 9S46 14 46 24z', '#14806a');
  p.add('circle', { cx: 32, cy: 8.5, r: 3.2, fill: '#14806a', stroke: INK, 'stroke-width': p.w });
  p.shape(
    'M16.5 21h31a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-31a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5z',
    '#0d5c4c',
  );
  if (!p.small) for (const x of [21, 26.5, 32, 37.5, 43]) p.line(`M${x} 22.6v3.2`, 1.2, '#3fb391');
  // Bushy white brows, which tilt when worried.
  const t = p.mood === 'worried' ? -1.8 : 0; // worried: inner ends up
  p.shape(
    `M20 ${33 - t}C21.5 ${29.5 - t} 27 ${29.5 + t} 29.5 ${32 + t}C26.5 ${32.5 + t} 23.5 33 20 ${34.5 - t}z`,
    '#f7f5ef',
    p.w * 0.8,
  );
  p.shape(
    `M44 ${33 - t}C42.5 ${29.5 - t} 37 ${29.5 + t} 34.5 ${32 + t}C37.5 ${32.5 + t} 40.5 33 44 ${34.5 - t}z`,
    '#f7f5ef',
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
    '#ffffff',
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
  // A pale frost cloak and its hood.
  p.shape('M6 66C8 53 18 48 32 48S56 53 58 66z', '#e6f4ff');
  p.shape(
    'M11 57C9 38 15 21 32 15.5C49 21 55 38 53 57C46 52 39 50.5 32 50.5S18 52 11 57z',
    '#e6f4ff',
  );
  // Deep blue inside the hood.
  p.shape(
    'M18 51C16.5 37 22 26 32 24C42 26 47.5 37 46 51C41 48.5 36.5 47.5 32 47.5S23 48.5 18 51z',
    '#25466f',
  );
  // Her crown: ice shards on the hood.
  p.shape(
    'M19.5 22.5L21 10L26 18L32 3L38 18L43 10L44.5 22.5C40.5 19.5 36.5 18.3 32 18.3S23.5 19.5 19.5 22.5z',
    '#c9eeff',
  );
  if (!p.small) p.line('M32 6.5V17M22 13l2.5 6M42 13l-2.5 6', 1.2, '#ffffff');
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
      p.line(`M${x - 2.7} 38.3h5.4`, p.w * 0.9);
    }
  } else {
    eyes(p, 27.5, 36.5, 38.5, 1.9);
  }
  worryBrows(p, 27.5, 36.5, 34);
  cheeks(p, 24.5, 39.5, 42);
  mouth(p, 32, 44.5, 2.4);
  // An ice-shard clasp at the throat.
  p.shape('M32 49l3.6 4.6L32 60l-3.6 -6.4z', '#9fe0ff', p.small ? 2 : 1.5);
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
  // Gran's mill wheel, mud-dark, with eyes in the hub.
  p.add('circle', { cx: 32, cy: 34, r: 24, fill: '#6b4a2f', stroke: INK, 'stroke-width': p.w });
  p.add('circle', { cx: 32, cy: 34, r: 17, fill: '#3d2b1d', stroke: INK, 'stroke-width': p.w });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.shape(
      `M${32 + c * 17 - s * 3} ${34 + s * 17 + c * 3}L${32 + c * 26 - s * 3.6} ${34 + s * 26 + c * 3.6}L${32 + c * 26 + s * 3.6} ${34 + s * 26 - c * 3.6}L${32 + c * 17 + s * 3} ${34 + s * 17 - c * 3}z`,
      '#8a6440',
      p.w * 0.85,
    );
  }
  p.add('circle', { cx: 32, cy: 34, r: 11, fill: '#55402b', stroke: INK, 'stroke-width': p.w });
  lamps(p, 27.5, 36.5, 33.5);
  // Reeds and weed hanging off it.
  p.shape('M18 16C20 22 17 26 20 31L17 32C14 27 16 22 14.5 17z', '#5d8a4c', p.w * 0.8);
  if (!p.small)
    p.add('path', {
      d: 'M28 40q4 3 8 0',
      fill: 'none',
      stroke: '#dffaf4',
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
    });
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
